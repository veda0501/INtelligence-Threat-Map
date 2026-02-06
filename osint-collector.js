const axios = require('axios');

// OSINT Source Collectors
class OSINTCollector {
    constructor() {
        this.sources = {
            cyber: [],
            health: [],
            economic: [],
            political: [],
            disaster: []
        };
    }

    // Collect from all sources
    async collectAllSources() {
        const allEvents = [];
        
        try {
            // Collect from various sources in parallel
            const [cyberEvents, healthEvents, disasterEvents, newsEvents] = await Promise.all([
                this.collectCyberThreats(),
                this.collectHealthThreats(),
                this.collectDisasterAlerts(),
                this.collectNewsFeeds()
            ]);
            
            allEvents.push(...cyberEvents, ...healthEvents, ...disasterEvents, ...newsEvents);
        } catch (error) {
            console.error('Error collecting OSINT data:', error.message);
        }
        
        return allEvents;
    }

    // Cyber Threat Collection
    async collectCyberThreats() {
        const events = [];
        
        try {
            // Example: US-CERT Alerts (you'll need to implement actual API calls)
            // This is a placeholder structure
            const mockCyberData = this.generateMockCyberData();
            events.push(...mockCyberData);
            
            // Add more cyber threat sources:
            // - CISA Alerts
            // - CERT advisories
            // - VirusTotal
            // - AlienVault OTX
            // - Threat intelligence feeds
            
        } catch (error) {
            console.error('Cyber threat collection error:', error.message);
        }
        
        return events;
    }

    // Health Threat Collection
    async collectHealthThreats() {
        const events = [];
        
        try {
            // WHO Disease Outbreak News
            const mockHealthData = this.generateMockHealthData();
            events.push(...mockHealthData);
            
            // Add more health sources:
            // - WHO alerts
            // - CDC reports
            // - ProMED-mail
            // - HealthMap
            
        } catch (error) {
            console.error('Health threat collection error:', error.message);
        }
        
        return events;
    }

    // Disaster Alert Collection
    async collectDisasterAlerts() {
        const events = [];
        
        try {
            // GDACS - Global Disaster Alert and Coordination System
            const gdacsUrl = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';
            
            try {
                const response = await axios.get(gdacsUrl, {
                    params: {
                        limit: 10,
                        fromDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
                    },
                    timeout: 5000
                });
                
                if (response.data && response.data.features) {
                    response.data.features.forEach(feature => {
                        events.push({
                            title: feature.properties.name || 'Disaster Event',
                            description: feature.properties.description || 'Natural disaster detected',
                            category: 'environmental',
                            severity: this.mapGDACSAlertLevel(feature.properties.alertlevel),
                            location: {
                                country: feature.properties.country || 'Unknown',
                                coordinates: [
                                    feature.geometry.coordinates[1],
                                    feature.geometry.coordinates[0]
                                ]
                            },
                            eventTime: feature.properties.fromdate || new Date().toISOString(),
                            sources: [{
                                name: 'GDACS',
                                url: `https://www.gdacs.org/report.aspx?eventid=${feature.properties.eventid}`,
                                reliability: 'high'
                            }],
                            indicators: [feature.properties.eventtype || 'disaster'],
                            impactedSectors: ['Infrastructure', 'Public Safety', 'Health']
                        });
                    });
                }
            } catch (apiError) {
                console.log('GDACS API not available, using mock data');
                events.push(...this.generateMockDisasterData());
            }
            
        } catch (error) {
            console.error('Disaster alert collection error:', error.message);
        }
        
        return events;
    }

    // News Feed Collection
    async collectNewsFeeds() {
        const events = [];
        
        try {
            // Mock news-based threats (replace with actual News API)
            const mockNewsData = this.generateMockNewsData();
            events.push(...mockNewsData);
            
            // Add news API sources:
            // - NewsAPI
            // - Reuters
            // - AP News
            // Filter for threat-related keywords
            
        } catch (error) {
            console.error('News feed collection error:', error.message);
        }
        
        return events;
    }

    // Helper: Map GDACS alert levels
    mapGDACSAlertLevel(level) {
        const mapping = {
            'Red': 'critical',
            'Orange': 'high',
            'Green': 'medium'
        };
        return mapping[level] || 'medium';
    }

    // Mock Data Generators (for demonstration when APIs aren't available)
    generateMockCyberData() {
        const samples = [
            {
                title: 'Ransomware Campaign Targeting Healthcare Sector',
                description: 'Multiple healthcare organizations report ransomware infections affecting critical systems',
                category: 'cyber',
                severity: 'high',
                location: {
                    country: 'United States',
                    coordinates: [37.0902, -95.7129]
                },
                eventTime: new Date().toISOString(),
                sources: [{
                    name: 'US-CERT',
                    url: 'https://www.cisa.gov/uscert/',
                    reliability: 'high'
                }],
                indicators: ['ransomware', 'healthcare', 'encryption'],
                impactedSectors: ['Healthcare', 'IT Infrastructure']
            },
            {
                title: 'Critical Vulnerability in Popular Web Framework',
                description: 'Zero-day vulnerability discovered allowing remote code execution',
                category: 'cyber',
                severity: 'critical',
                location: {
                    country: 'Global',
                    coordinates: [20.0, 0.0]
                },
                eventTime: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
                sources: [{
                    name: 'NVD',
                    url: 'https://nvd.nist.gov/',
                    reliability: 'high'
                }],
                indicators: ['CVE-2026-XXXX', 'RCE', 'authentication bypass'],
                impactedSectors: ['Technology', 'Finance', 'Government']
            }
        ];
        
        return samples;
    }

    generateMockHealthData() {
        return [
            {
                title: 'Avian Influenza Outbreak in Southeast Asia',
                description: 'WHO reports increased cases of H5N1 in poultry farms with human transmission concern',
                category: 'health',
                severity: 'high',
                location: {
                    country: 'Vietnam',
                    coordinates: [14.0583, 108.2772]
                },
                eventTime: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
                sources: [{
                    name: 'WHO',
                    url: 'https://www.who.int/emergencies/disease-outbreak-news',
                    reliability: 'high'
                }],
                indicators: ['H5N1', 'avian flu', 'zoonotic transmission'],
                impactedSectors: ['Healthcare', 'Agriculture', 'Food Supply']
            }
        ];
    }

    generateMockDisasterData() {
        return [
            {
                title: 'Major Earthquake Strikes Pacific Region',
                description: '7.2 magnitude earthquake detected with tsunami warning issued',
                category: 'environmental',
                severity: 'critical',
                location: {
                    country: 'Indonesia',
                    coordinates: [-2.5489, 118.0149]
                },
                eventTime: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
                sources: [{
                    name: 'USGS',
                    url: 'https://earthquake.usgs.gov/',
                    reliability: 'high'
                }],
                indicators: ['earthquake', 'tsunami warning', 'magnitude 7.2'],
                impactedSectors: ['Infrastructure', 'Public Safety', 'Transportation']
            }
        ];
    }

    generateMockNewsData() {
        return [
            {
                title: 'Political Tensions Escalate in Eastern Europe',
                description: 'Diplomatic relations strained following border incident',
                category: 'political',
                severity: 'medium',
                location: {
                    country: 'Poland',
                    coordinates: [51.9194, 19.1451]
                },
                eventTime: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
                sources: [{
                    name: 'Reuters',
                    url: 'https://www.reuters.com/',
                    reliability: 'high'
                }],
                indicators: ['diplomatic incident', 'border security'],
                impactedSectors: ['Government', 'International Relations']
            },
            {
                title: 'Major Oil Pipeline Disruption Affects Supply',
                description: 'Technical failure halts oil flow through critical pipeline infrastructure',
                category: 'economic',
                severity: 'high',
                location: {
                    country: 'Saudi Arabia',
                    coordinates: [23.8859, 45.0792]
                },
                eventTime: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
                sources: [{
                    name: 'Bloomberg',
                    url: 'https://www.bloomberg.com/',
                    reliability: 'high'
                }],
                indicators: ['pipeline failure', 'oil supply', 'infrastructure damage'],
                impactedSectors: ['Energy', 'Economy', 'Transportation']
            }
        ];
    }
}

module.exports = new OSINTCollector();
