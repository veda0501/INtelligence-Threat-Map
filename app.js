// Configuration
const API_URL = 'http://localhost:3000';
let map;
let markers = [];
let threats = [];
let socket;
let currentRole = 'public';

// Category Icon Mappings
const categoryIcons = {
    cyber: '🛡️',
    health: '⚕️',
    economic: '📊',
    political: '🏛️',
    terrorism: '⚠️',
    environmental: '🌿',
    hybrid: '🔗'
};

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    initializeWebSocket();
    setupEventListeners();
    loadThreats();
});

// Initialize Leaflet Map
function initializeMap() {
    map = L.map('map', {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 18
    });

    // Dark theme map tiles
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(map);
}

// Initialize WebSocket Connection
function initializeWebSocket() {
    socket = io(API_URL);
    
    socket.on('connect', () => {
        updateConnectionStatus(true);
        console.log('Connected to server');
    });
    
    socket.on('disconnect', () => {
        updateConnectionStatus(false);
        console.log('Disconnected from server');
    });
    
    socket.on('newThreat', (threat) => {
        console.log('New threat received:', threat);
        addThreat(threat);
        showNotification(`New ${threat.category} threat detected in ${threat.location.country}`);
    });
    
    socket.on('threatUpdate', (threat) => {
        console.log('Threat updated:', threat);
        updateThreat(threat);
    });
}

// Update connection status indicator
function updateConnectionStatus(connected) {
    const indicator = document.getElementById('liveStatus');
    const statusText = document.getElementById('statusText');
    
    if (connected) {
        indicator.classList.add('connected');
        indicator.classList.remove('disconnected');
        statusText.textContent = 'Live';
    } else {
        indicator.classList.remove('connected');
        indicator.classList.add('disconnected');
        statusText.textContent = 'Delayed';
    }
}

// Load threats from server
async function loadThreats() {
    try {
        const response = await fetch(`${API_URL}/api/threats`);
        const data = await response.json();
        
        threats = data.threats || [];
        renderThreats();
        updateStatistics();
    } catch (error) {
        console.error('Error loading threats:', error);
        document.getElementById('threatFeedContainer').innerHTML = 
            '<p class="loading">Error loading threats. Please check server connection.</p>';
    }
}

// Render threats on map and feed
function renderThreats() {
    clearMarkers();
    const filteredThreats = getFilteredThreats();
    
    filteredThreats.forEach(threat => {
        addMarkerToMap(threat);
    });
    
    renderThreatFeed(filteredThreats);
}

// Add marker to map
function addMarkerToMap(threat) {
    if (!threat.location || !threat.location.coordinates) return;
    
    const [lat, lng] = threat.location.coordinates;
    const color = getSeverityColor(threat.severity);
    const icon = getCategoryIcon(threat.category);
    
    // Create custom HTML icon with category symbol and severity color border
    const iconHtml = `
        <div class="map-marker-container" style="border-color: ${color}">
            <span class="map-marker-icon">${icon}</span>
        </div>
    `;
    
    const customIcon = L.divIcon({
        html: iconHtml,
        className: 'custom-marker',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16]
    });
    
    const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
    marker.bindPopup(createPopupContent(threat));
    marker.on('click', () => showThreatModal(threat));
    
    // Add hover effect for better visibility
    const markerEl = marker.getElement();
    if (markerEl) {
        markerEl.addEventListener('mouseover', () => {
            markerEl.style.filter = 'brightness(1.3) drop-shadow(0 0 4px rgba(255,201,68,0.5))';
        });
        markerEl.addEventListener('mouseout', () => {
            markerEl.style.filter = 'brightness(1)';
        });
    }
    
    markers.push(marker);
}

// Create popup content
function createPopupContent(threat) {
    return `
        <div class="map-popup">
            <div class="map-popup-title">${threat.title}</div>
            <div class="map-popup-id">${threat.threatId}</div>
            <div class="map-popup-grid">
                <div><span class="map-popup-label">Category</span>${threat.category}</div>
                <div><span class="map-popup-label">Severity</span><span class="severity-text ${threat.severity}">${threat.severity}</span></div>
                <div><span class="map-popup-label">Location</span>${threat.location.country}</div>
                <div><span class="map-popup-label">Status</span>${threat.status}</div>
            </div>
            <button class="btn-inline" onclick="showThreatModal('${threat.threatId}')">View Details</button>
        </div>
    `;
}

// Render threat feed
function renderThreatFeed(threats) {
    const container = document.getElementById('threatFeedContainer');
    
    if (threats.length === 0) {
        container.innerHTML = '<p class="loading">No threats match current filters.</p>';
        return;
    }
    
    container.innerHTML = threats.slice(0, 20).map(threat => `
        <div class="threat-card severity-${threat.severity}" onclick="showThreatModal('${threat.threatId}')">
            <div class="threat-id">${threat.threatId}</div>
            <div class="threat-title">${threat.title}</div>
            <div class="threat-meta">
                <span class="threat-location">${threat.location.country}</span>
                <span class="threat-time">${formatTime(threat.eventTime)}</span>
            </div>
            <div class="threat-severity">${threat.severity}</div>
        </div>
    `).join('');
}

// Show threat detail modal
function showThreatModal(threatIdOrObj) {
    let threat;
    
    if (typeof threatIdOrObj === 'string') {
        threat = threats.find(t => t.threatId === threatIdOrObj);
    } else {
        threat = threatIdOrObj;
    }
    
    if (!threat) return;
    
    const modal = document.getElementById('threatModal');
    const modalBody = document.getElementById('modalBody');
    
    modalBody.innerHTML = `
        <div class="modal-header">
            <div class="modal-threat-id">${threat.threatId}</div>
            <h2 class="modal-threat-title">${threat.title}</h2>
        </div>
        
        <div class="modal-section">
            <h3>Overview</h3>
            <p>${threat.description}</p>
        </div>
        
        <div class="modal-section">
            <h3>Classification</h3>
            <div class="modal-grid">
                <div class="modal-field">
                    <div class="field-label">Primary Category</div>
                    <div class="field-value">${threat.category}</div>
                </div>
                <div class="modal-field">
                    <div class="field-label">Severity</div>
                    <div class="field-value">
                        <span class="severity-badge ${threat.severity}">${threat.severity}</span>
                    </div>
                </div>
                <div class="modal-field">
                    <div class="field-label">Status</div>
                    <div class="field-value">${threat.status}</div>
                </div>
                <div class="modal-field">
                    <div class="field-label">Event Time</div>
                    <div class="field-value">${new Date(threat.eventTime).toLocaleString()}</div>
                </div>
            </div>
        </div>
        
        <div class="modal-section">
            <h3>Location</h3>
            <div class="modal-grid">
                <div class="modal-field">
                    <div class="field-label">Country</div>
                    <div class="field-value">${threat.location.country}</div>
                </div>
                <div class="modal-field">
                    <div class="field-label">Coordinates</div>
                    <div class="field-value">${threat.location.coordinates.join(', ')}</div>
                </div>
            </div>
        </div>
        
        <div class="modal-section">
            <h3>Impact</h3>
            <div class="modal-field">
                <div class="field-label">Impacted Sectors</div>
                <div class="field-value">${threat.impactedSectors.join(', ')}</div>
            </div>
            ${threat.secondaryTags && threat.secondaryTags.length > 0 ? `
                <div class="modal-field">
                    <div class="field-label">Secondary Tags</div>
                    <div class="field-value">${threat.secondaryTags.join(', ')}</div>
                </div>
            ` : ''}
        </div>
        
        <div class="modal-section">
            <h3>Evidence & Indicators</h3>
            <div class="indicators-list">
                ${threat.indicators.map(ind => `<span class="indicator-tag">${ind}</span>`).join('')}
            </div>
        </div>
        
        <div class="modal-section">
            <h3>Sources</h3>
            <ul class="source-list">
                ${threat.sources.map(source => `
                    <li>
                        <strong>${source.name}</strong> (Reliability: ${source.reliability})<br>
                        <a href="${source.url}" target="_blank">${source.url}</a>
                    </li>
                `).join('')}
            </ul>
        </div>
        
        <div class="modal-section">
            <h3>Confidence Level</h3>
            <div class="confidence-bar">
                <div class="confidence-fill" style="width: ${threat.confidence}%">
                    ${threat.confidence}%
                </div>
            </div>
        </div>
        
        ${threat.relatedThreats && threat.relatedThreats.length > 0 ? `
            <div class="modal-section">
                <h3>Related Threats</h3>
                <div class="related-threats">
                    ${threat.relatedThreats.map(relId => {
                        const relThreat = threats.find(t => t.threatId === relId);
                        return relThreat ? `
                            <div class="related-threat-item" onclick="showThreatModal('${relId}')">
                                <strong>${relThreat.threatId}</strong> - ${relThreat.title}
                            </div>
                        ` : '';
                    }).join('')}
                </div>
            </div>
        ` : ''}
    `;
    
    modal.style.display = 'block';
}

// Setup event listeners
function setupEventListeners() {
    // Role selector
    document.getElementById('roleSelect').addEventListener('change', (e) => {
        currentRole = e.target.value;
        applyRolePermissions();
    });
    
    // Filter checkboxes
    document.querySelectorAll('.category-filter, .severity-filter, .status-filter').forEach(checkbox => {
        checkbox.addEventListener('change', renderThreats);
    });
    
    // Time filter
    document.getElementById('timeFilter').addEventListener('change', renderThreats);
    
    // Search
    document.getElementById('searchBtn').addEventListener('click', performSearch);
    document.getElementById('searchInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });
    
    // Reset filters
    document.getElementById('resetFilters').addEventListener('click', resetFilters);
    
    // Modal close
    document.querySelector('.close').addEventListener('click', () => {
        document.getElementById('threatModal').style.display = 'none';
    });
    
    window.addEventListener('click', (e) => {
        const modal = document.getElementById('threatModal');
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

// Get filtered threats based on current filters
function getFilteredThreats() {
    let filtered = [...threats];
    
    // Category filter
    const selectedCategories = Array.from(document.querySelectorAll('.category-filter:checked'))
        .map(cb => cb.value);
    if (selectedCategories.length > 0) {
        filtered = filtered.filter(t => selectedCategories.includes(t.category));
    }
    
    // Severity filter
    const selectedSeverities = Array.from(document.querySelectorAll('.severity-filter:checked'))
        .map(cb => cb.value);
    if (selectedSeverities.length > 0) {
        filtered = filtered.filter(t => selectedSeverities.includes(t.severity));
    }
    
    // Status filter
    const selectedStatuses = Array.from(document.querySelectorAll('.status-filter:checked'))
        .map(cb => cb.value);
    if (selectedStatuses.length > 0) {
        filtered = filtered.filter(t => selectedStatuses.includes(t.status));
    }
    
    // Time filter
    const timeFilter = document.getElementById('timeFilter').value;
    if (timeFilter !== 'all') {
        const now = new Date();
        const timeMap = {
            '24h': 24 * 60 * 60 * 1000,
            '7d': 7 * 24 * 60 * 60 * 1000,
            '30d': 30 * 24 * 60 * 60 * 1000
        };
        const cutoff = new Date(now - timeMap[timeFilter]);
        filtered = filtered.filter(t => new Date(t.eventTime) >= cutoff);
    }
    
    return filtered;
}

// Perform search
function performSearch() {
    const query = document.getElementById('searchInput').value.trim().toLowerCase();
    if (!query) {
        renderThreats();
        return;
    }
    
    const results = threats.filter(t => 
        t.threatId.toLowerCase().includes(query) ||
        t.title.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query) ||
        t.location.country.toLowerCase().includes(query)
    );
    
    clearMarkers();
    results.forEach(threat => addMarkerToMap(threat));
    renderThreatFeed(results);
}

// Reset all filters
function resetFilters() {
    document.querySelectorAll('.category-filter, .severity-filter, .status-filter').forEach(cb => {
        cb.checked = cb.classList.contains('category-filter') || 
                     cb.classList.contains('severity-filter') ||
                     cb.value === 'emerging' || cb.value === 'ongoing';
    });
    document.getElementById('timeFilter').value = '24h';
    document.getElementById('searchInput').value = '';
    renderThreats();
}

// Apply role-based permissions
function applyRolePermissions() {
    // Role-based filtering logic
    // Public: Only high-level information
    // Student: Learning-focused view
    // Analyst: Full access
    renderThreats();
}

// Helper functions
function clearMarkers() {
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
}

function addThreat(threat) {
    threats.unshift(threat);
    renderThreats();
    updateStatistics();
}

function updateThreat(updatedThreat) {
    const index = threats.findIndex(t => t.threatId === updatedThreat.threatId);
    if (index !== -1) {
        threats[index] = updatedThreat;
        renderThreats();
        updateStatistics();
    }
}

function updateStatistics() {
    const activeThreats = threats.filter(t => t.status !== 'resolved').length;
    document.getElementById('activeThreatCount').textContent = activeThreats;
    document.getElementById('lastUpdate').textContent = new Date().toLocaleTimeString();
    
    // Count unique sources
    const uniqueSources = new Set();
    threats.forEach(t => {
        t.sources.forEach(s => uniqueSources.add(s.name));
    });
    document.getElementById('sourceCount').textContent = uniqueSources.size;
}

function getSeverityColor(severity) {
    const colors = {
        critical: '#c9302c',
        high: '#e67e22',
        medium: '#f4d03f',
        low: '#5a8770'
    };
    return colors[severity] || '#888';
}

function getCategoryIcon(category) {
    return categoryIcons[category] || '📌';
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}

function showNotification(message) {
    // Simple console notification for now
    // Can be enhanced with browser notifications API
    console.log('Notification:', message);
}

// Make showThreatModal available globally for onclick handlers
window.showThreatModal = showThreatModal;
