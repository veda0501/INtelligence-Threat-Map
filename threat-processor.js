const validator = require('validator');

// Threat Processing and Validation Engine
class ThreatProcessor {
    constructor() {
        this.threatIdCounter = this.initializeThreatId();
    }

    // Initialize threat ID counter
    initializeThreatId() {
        const now = new Date();
        const year = now.getFullYear();
        return {
            year: year,
            counter: 1
        };
    }

    // Generate unique threat ID
    generateThreatId() {
        const now = new Date();
        const year = now.getFullYear();
        
        if (this.threatIdCounter.year !== year) {
            this.threatIdCounter.year = year;
            this.threatIdCounter.counter = 1;
        }
        
        const id = `TM-${year}-${String(this.threatIdCounter.counter).padStart(6, '0')}`;
        this.threatIdCounter.counter++;
        
        return id;
    }

    // Main threat processing function
    async processThreat(rawEvent) {
        try {
            // Step 1: Validate mandatory fields
            if (!this.validateMandatoryFields(rawEvent)) {
                console.log('  ✗ Threat rejected: Missing mandatory fields');
                return null;
            }

            // Step 2: Verify and sanitize data
            const sanitized = this.sanitizeData(rawEvent);

            // Step 3: Calculate confidence score
            const confidence = this.calculateConfidence(sanitized);
            
            if (confidence < 50) {
                console.log('  ✗ Threat rejected: Low confidence score');
                return null;
            }

            // Step 4: Check ethical constraints
            if (!this.checkEthicalConstraints(sanitized)) {
                console.log('  ✗ Threat rejected: Ethical constraint violation');
                return null;
            }

            // Step 5: Assign category and severity
            const category = this.assignCategory(sanitized);
            const severity = this.assignSeverity(sanitized, category);

            // Step 6: Determine impacted sectors
            const impactedSectors = this.determineImpactedSectors(sanitized, category);

            // Step 7: Extract and validate indicators
            const indicators = this.extractIndicators(sanitized);

            // Step 8: Build final threat object
            const threat = {
                threatId: this.generateThreatId(),
                title: sanitized.title,
                description: sanitized.description,
                eventTime: sanitized.eventTime || new Date().toISOString(),
                location: sanitized.location,
                category: category,
                severity: severity,
                status: 'emerging',
                impactedSectors: impactedSectors,
                indicators: indicators,
                sources: sanitized.sources,
                confidence: confidence,
                secondaryTags: sanitized.secondaryTags || [],
                relatedThreats: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            return threat;

        } catch (error) {
            console.error('Error processing threat:', error.message);
            return null;
        }
    }

    // Validate mandatory fields
    validateMandatoryFields(event) {
        const requiredFields = [
            'title',
            'description',
            'location',
            'sources'
        ];

        for (const field of requiredFields) {
            if (!event[field]) {
                return false;
            }
        }

        // Validate location structure
        if (!event.location.country || !event.location.coordinates) {
            return false;
        }

        // Validate coordinates
        const [lat, lng] = event.location.coordinates;
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            return false;
        }

        // Validate sources
        if (!Array.isArray(event.sources) || event.sources.length === 0) {
            return false;
        }

        return true;
    }

    // Sanitize and clean data
    sanitizeData(event) {
        return {
            title: validator.escape(event.title.substring(0, 200)),
            description: validator.escape(event.description.substring(0, 1000)),
            location: {
                country: validator.escape(event.location.country),
                coordinates: event.location.coordinates
            },
            eventTime: event.eventTime || new Date().toISOString(),
            sources: event.sources.map(source => ({
                name: validator.escape(source.name),
                url: source.url,
                reliability: source.reliability || 'medium'
            })),
            category: event.category,
            severity: event.severity,
            indicators: event.indicators || [],
            impactedSectors: event.impactedSectors || [],
            secondaryTags: event.secondaryTags || []
        };
    }

    // Calculate confidence score
    calculateConfidence(event) {
        let score = 0;

        // Source reliability (40 points)
        const reliabilityScores = {
            'high': 40,
            'medium': 25,
            'low': 10
        };
        
        const sourceScore = event.sources.reduce((acc, source) => {
            return acc + (reliabilityScores[source.reliability] || 10);
        }, 0) / event.sources.length;
        score += sourceScore;

        // Multiple sources (20 points)
        if (event.sources.length >= 3) score += 20;
        else if (event.sources.length === 2) score += 10;
        else score += 5;

        // Indicators present (20 points)
        if (event.indicators && event.indicators.length > 0) {
            score += Math.min(event.indicators.length * 5, 20);
        }

        // Recent event (10 points)
        if (event.eventTime) {
            const eventDate = new Date(event.eventTime);
            const now = new Date();
            const hoursSince = (now - eventDate) / (1000 * 60 * 60);
            
            if (hoursSince < 24) score += 10;
            else if (hoursSince < 72) score += 5;
        }

        // Description detail (10 points)
        if (event.description.length > 100) score += 10;
        else if (event.description.length > 50) score += 5;

        return Math.min(Math.round(score), 100);
    }

    // Check ethical constraints
    checkEthicalConstraints(event) {
        const title = event.title.toLowerCase();
        const description = event.description.toLowerCase();
        const combined = title + ' ' + description;

        // No personal data
        const piiPatterns = [
            /\b\d{3}-\d{2}-\d{4}\b/, // SSN
            /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
            /\b\d{16}\b/, // Credit card
            /phone:\s*\d+/i
        ];

        for (const pattern of piiPatterns) {
            if (pattern.test(combined)) {
                return false;
            }
        }

        // No panic-inducing language without evidence
        const panicWords = ['imminent attack', 'massive casualties expected', 'doomsday'];
        const hasEvidence = event.indicators && event.indicators.length > 2;
        
        for (const word of panicWords) {
            if (combined.includes(word) && !hasEvidence) {
                return false;
            }
        }

        // No attribution without verified evidence
        const attributionWords = ['carried out by', 'orchestrated by', 'perpetrated by'];
        const hasHighReliability = event.sources.some(s => s.reliability === 'high');
        
        for (const word of attributionWords) {
            if (combined.includes(word) && !hasHighReliability) {
                return false;
            }
        }

        return true;
    }

    // Assign primary category
    assignCategory(event) {
        if (event.category) {
            return event.category;
        }

        const title = event.title.toLowerCase();
        const description = event.description.toLowerCase();
        const combined = title + ' ' + description;

        // Category keywords
        const categoryKeywords = {
            cyber: ['ransomware', 'malware', 'hack', 'cyber attack', 'data breach', 'ddos', 'vulnerability', 'exploit', 'phishing'],
            health: ['disease', 'outbreak', 'pandemic', 'epidemic', 'virus', 'infection', 'health crisis', 'contamination'],
            economic: ['market crash', 'economic crisis', 'inflation', 'recession', 'supply chain', 'oil price', 'financial'],
            political: ['election', 'coup', 'sanctions', 'diplomatic', 'protest', 'political crisis', 'government'],
            terrorism: ['terrorist attack', 'bombing', 'hostage', 'extremist', 'terror threat'],
            environmental: ['earthquake', 'tsunami', 'hurricane', 'flood', 'wildfire', 'volcano', 'disaster', 'storm']
        };

        let maxScore = 0;
        let selectedCategory = 'hybrid';

        for (const [category, keywords] of Object.entries(categoryKeywords)) {
            let score = 0;
            for (const keyword of keywords) {
                if (combined.includes(keyword)) {
                    score++;
                }
            }
            
            if (score > maxScore) {
                maxScore = score;
                selectedCategory = category;
            }
        }

        return selectedCategory;
    }

    // Assign severity level
    assignSeverity(event, category) {
        if (event.severity) {
            return event.severity;
        }

        let score = 0;

        // Impact indicators
        const criticalWords = ['critical', 'severe', 'massive', 'widespread', 'major'];
        const highWords = ['significant', 'substantial', 'serious', 'considerable'];
        const combined = (event.title + ' ' + event.description).toLowerCase();

        criticalWords.forEach(word => {
            if (combined.includes(word)) score += 3;
        });

        highWords.forEach(word => {
            if (combined.includes(word)) score += 2;
        });

        // Multiple sectors impacted
        if (event.impactedSectors && event.impactedSectors.length > 3) {
            score += 2;
        }

        // Category-specific severity
        if (category === 'cyber' && combined.includes('ransomware')) score += 2;
        if (category === 'health' && combined.includes('pandemic')) score += 3;
        if (category === 'terrorism') score += 3;

        // Determine severity
        if (score >= 7) return 'critical';
        if (score >= 4) return 'high';
        if (score >= 2) return 'medium';
        return 'low';
    }

    // Determine impacted sectors
    determineImpactedSectors(event, category) {
        if (event.impactedSectors && event.impactedSectors.length > 0) {
            return event.impactedSectors;
        }

        const sectors = new Set();
        const combined = (event.title + ' ' + event.description).toLowerCase();

        const sectorKeywords = {
            'Healthcare': ['hospital', 'health', 'medical', 'patient', 'clinic'],
            'Finance': ['bank', 'financial', 'market', 'currency', 'investment'],
            'Government': ['government', 'federal', 'state', 'military', 'defense'],
            'Technology': ['software', 'technology', 'IT', 'system', 'network'],
            'Energy': ['power', 'electricity', 'energy', 'oil', 'gas', 'pipeline'],
            'Transportation': ['airport', 'airline', 'shipping', 'transport', 'logistics'],
            'Infrastructure': ['infrastructure', 'water', 'utilities', 'communication'],
            'Agriculture': ['farm', 'agriculture', 'crop', 'food supply'],
            'Education': ['school', 'university', 'education', 'student'],
            'Public Safety': ['safety', 'emergency', 'rescue', 'evacuation']
        };

        for (const [sector, keywords] of Object.entries(sectorKeywords)) {
            for (const keyword of keywords) {
                if (combined.includes(keyword)) {
                    sectors.add(sector);
                    break;
                }
            }
        }

        // Default sectors by category
        const defaultSectors = {
            cyber: ['Technology', 'Government'],
            health: ['Healthcare', 'Public Safety'],
            economic: ['Finance', 'Government'],
            political: ['Government'],
            terrorism: ['Public Safety', 'Government'],
            environmental: ['Infrastructure', 'Public Safety']
        };

        if (sectors.size === 0) {
            return defaultSectors[category] || ['General'];
        }

        return Array.from(sectors);
    }

    // Extract indicators
    extractIndicators(event) {
        if (event.indicators && event.indicators.length > 0) {
            return event.indicators;
        }

        const indicators = new Set();
        const combined = (event.title + ' ' + event.description).toLowerCase();

        // Common threat indicators
        const indicatorPatterns = [
            /cve-\d{4}-\d+/gi,  // CVE IDs
            /\b[a-f0-9]{32,64}\b/gi,  // Hashes
            /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g  // IP addresses (simplified)
        ];

        for (const pattern of indicatorPatterns) {
            const matches = combined.match(pattern);
            if (matches) {
                matches.forEach(match => indicators.add(match));
            }
        }

        // Extract key terms
        const keyTerms = combined.match(/\b[a-z]{4,}\b/g) || [];
        const importantTerms = keyTerms.filter(term => 
            term.length > 5 && 
            !['the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'been'].includes(term)
        );

        importantTerms.slice(0, 5).forEach(term => indicators.add(term));

        return Array.from(indicators).slice(0, 10);
    }

    // Update threat status (for ongoing monitoring)
    updateThreatStatus(threat, newStatus) {
        const validStatuses = ['emerging', 'ongoing', 'resolved'];
        
        if (!validStatuses.includes(newStatus)) {
            return threat;
        }

        threat.status = newStatus;
        threat.updatedAt = new Date().toISOString();

        return threat;
    }

    // Link related threats
    linkRelatedThreats(threat1, threat2) {
        // Simple relationship detection
        const hasCommonSector = threat1.impactedSectors.some(s => 
            threat2.impactedSectors.includes(s)
        );

        const hasCommonIndicator = threat1.indicators.some(i => 
            threat2.indicators.includes(i)
        );

        const isSimilarLocation = threat1.location.country === threat2.location.country;

        if (hasCommonSector && (hasCommonIndicator || isSimilarLocation)) {
            if (!threat1.relatedThreats.includes(threat2.threatId)) {
                threat1.relatedThreats.push(threat2.threatId);
            }
            if (!threat2.relatedThreats.includes(threat1.threatId)) {
                threat2.relatedThreats.push(threat1.threatId);
            }
        }
    }
}

module.exports = new ThreatProcessor();
