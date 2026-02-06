require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const cron = require('node-cron');
const { MongoClient } = require('mongodb');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// Database connection
let db;
let threatsCollection;

async function connectToDatabase() {
    try {
        const client = await MongoClient.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017');
        db = client.db('threat_map');
        threatsCollection = db.collection('threats');
        
        // Create indexes
        await threatsCollection.createIndex({ threatId: 1 }, { unique: true });
        await threatsCollection.createIndex({ category: 1 });
        await threatsCollection.createIndex({ severity: 1 });
        await threatsCollection.createIndex({ eventTime: -1 });
        await threatsCollection.createIndex({ status: 1 });
        
        console.log('✓ Connected to MongoDB');
    } catch (error) {
        console.error('✗ MongoDB connection error:', error.message);
        console.log('  Running without database. Using in-memory storage.');
        // Fallback to in-memory storage
        threatsCollection = {
            threats: [],
            find: function() {
                return {
                    toArray: async () => this.threats,
                    sort: function() { return this; },
                    limit: function() { return this; }
                };
            },
            findOne: async function(query) {
                return this.threats.find(t => t.threatId === query.threatId);
            },
            insertOne: async function(doc) {
                this.threats.push(doc);
                return { insertedId: doc._id };
            },
            updateOne: async function(query, update) {
                const index = this.threats.findIndex(t => t.threatId === query.threatId);
                if (index !== -1) {
                    this.threats[index] = { ...this.threats[index], ...update.$set };
                }
            }
        };
    }
}

// Import OSINT collectors
const osintCollector = require('./osint-collector');
const threatProcessor = require('./threat-processor');

// WebSocket connection handling
io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    
    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

// REST API Routes

// Get all threats
app.get('/api/threats', async (req, res) => {
    try {
        const { category, severity, status, limit = 100 } = req.query;
        
        let query = {};
        if (category) query.category = category;
        if (severity) query.severity = severity;
        if (status) query.status = status;
        
        const threats = await threatsCollection
            .find(query)
            .sort({ eventTime: -1 })
            .limit(parseInt(limit))
            .toArray();
        
        res.json({ success: true, threats });
    } catch (error) {
        console.error('Error fetching threats:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get single threat by ID
app.get('/api/threats/:threatId', async (req, res) => {
    try {
        const threat = await threatsCollection.findOne({ threatId: req.params.threatId });
        
        if (!threat) {
            return res.status(404).json({ success: false, error: 'Threat not found' });
        }
        
        res.json({ success: true, threat });
    } catch (error) {
        console.error('Error fetching threat:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Search threats
app.get('/api/threats/search/:query', async (req, res) => {
    try {
        const query = req.params.query.toLowerCase();
        
        const threats = await threatsCollection.find({
            $or: [
                { threatId: { $regex: query, $options: 'i' } },
                { title: { $regex: query, $options: 'i' } },
                { description: { $regex: query, $options: 'i' } }
            ]
        }).toArray();
        
        res.json({ success: true, threats });
    } catch (error) {
        console.error('Error searching threats:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Manually add threat (for testing/analyst input)
app.post('/api/threats', async (req, res) => {
    try {
        const threat = await threatProcessor.processThreat(req.body);
        
        if (!threat) {
            return res.status(400).json({ success: false, error: 'Invalid threat data' });
        }
        
        await threatsCollection.insertOne(threat);
        
        // Broadcast to all connected clients
        io.emit('newThreat', threat);
        
        res.json({ success: true, threat });
    } catch (error) {
        console.error('Error adding threat:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update threat status
app.patch('/api/threats/:threatId', async (req, res) => {
    try {
        const { status, severity } = req.body;
        
        const updateData = {};
        if (status) updateData.status = status;
        if (severity) updateData.severity = severity;
        
        await threatsCollection.updateOne(
            { threatId: req.params.threatId },
            { $set: updateData }
        );
        
        const updatedThreat = await threatsCollection.findOne({ threatId: req.params.threatId });
        
        // Broadcast update
        io.emit('threatUpdate', updatedThreat);
        
        res.json({ success: true, threat: updatedThreat });
    } catch (error) {
        console.error('Error updating threat:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get statistics
app.get('/api/stats', async (req, res) => {
    try {
        const totalThreats = await threatsCollection.find({}).toArray();
        const activeThreats = totalThreats.filter(t => t.status !== 'resolved').length;
        
        const categoryCount = {};
        const severityCount = {};
        
        totalThreats.forEach(threat => {
            categoryCount[threat.category] = (categoryCount[threat.category] || 0) + 1;
            severityCount[threat.severity] = (severityCount[threat.severity] || 0) + 1;
        });
        
        res.json({
            success: true,
            stats: {
                total: totalThreats.length,
                active: activeThreats,
                resolved: totalThreats.length - activeThreats,
                byCategory: categoryCount,
                bySeverity: severityCount
            }
        });
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// OSINT Data Collection Jobs
async function collectAndProcessThreats() {
    console.log('🔄 Starting OSINT data collection...');
    
    try {
        const rawEvents = await osintCollector.collectAllSources();
        console.log(`  Found ${rawEvents.length} raw events`);
        
        for (const rawEvent of rawEvents) {
            const processedThreat = await threatProcessor.processThreat(rawEvent);
            
            if (processedThreat) {
                // Check if threat already exists
                const existing = await threatsCollection.findOne({ threatId: processedThreat.threatId });
                
                if (!existing) {
                    await threatsCollection.insertOne(processedThreat);
                    console.log(`  ✓ New threat added: ${processedThreat.threatId}`);
                    
                    // Broadcast to clients
                    io.emit('newThreat', processedThreat);
                }
            }
        }
        
        console.log('✓ OSINT collection complete');
    } catch (error) {
        console.error('✗ Error in data collection:', error.message);
    }
}

// Schedule data collection jobs
function scheduleJobs() {
    // Run every 15 minutes
    cron.schedule('*/15 * * * *', () => {
        console.log('\n⏰ Scheduled collection triggered');
        collectAndProcessThreats();
    });
    
    console.log('✓ Scheduled jobs configured');
}

// Initialize server
async function initializeServer() {
    await connectToDatabase();
    scheduleJobs();
    
    // Run initial collection
    setTimeout(() => {
        collectAndProcessThreats();
    }, 5000);
}

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log('\n=================================');
    console.log('🌍 Global Threat Mapping Server');
    console.log('=================================');
    console.log(`Server running on port ${PORT}`);
    console.log(`Local:    http://localhost:${PORT}`);
    console.log('=================================\n');
    
    initializeServer();
});

// Export for testing
module.exports = { app, io, threatsCollection };
