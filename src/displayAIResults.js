/**
 * Escapes HTML special characters to prevent XSS attacks
 * @param {string} text - The text to escape
 * @returns {string} - The escaped text
 */
function escapeHtml(text) {
    if (typeof text !== 'string') return text;
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Validates and displays AI-generated trip planning results
 * @param {Object} data - The AI response data
 * @param {Array} data.packingList - Array of packing categories with items
 * @param {Array} data.activities - Array of suggested activities
 * @param {Object} data.emailDraft - Email draft with subject and body
 * @throws {Error} If data structure is invalid
 */
function displayAIResults(data) {
    console.log('Displaying AI results:', data);

    // Validate data structure
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid data structure received from AI');
    }

    const { packingList, activities, emailDraft } = data;

    // Validate packingList
    if (!packingList || !Array.isArray(packingList)) {
        throw new Error('Packing list data is missing or invalid');
    }

    // Validate activities
    if (!activities || !Array.isArray(activities)) {
        throw new Error('Activities data is missing or invalid');
    }

    // Validate emailDraft
    if (!emailDraft || typeof emailDraft !== 'object' || Array.isArray(emailDraft)) {
        throw new Error('Email draft data is missing or invalid');
    }

    const packingPanel = document.getElementById('packing-panel');
    packingPanel.innerHTML = packingList.map(category => {
        if (!category || !category.category || !Array.isArray(category.items)) {
            console.warn('Invalid category data:', category);
            return '';
        }
        return `
            <div class="mb-4">
                <h4 class="font-semibold text-lg text-slate-800 mb-2">${escapeHtml(category.category)}</h4>
                <ul class="list-disc list-inside text-slate-600 space-y-1">
                    ${category.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </div>
        `;
    }).join('');

    const activitiesPanel = document.getElementById('activities-panel');
    activitiesPanel.innerHTML = activities.map(activity => {
        if (!activity || !activity.name || !activity.description || !activity.type) {
            console.warn('Invalid activity data:', activity);
            return '';
        }
        return `
            <div class="mb-4 pb-4 border-b border-slate-200 last:border-b-0">
                <h4 class="font-semibold text-lg text-slate-800">${escapeHtml(activity.name)} <span class="text-sm font-medium bg-blue-100 text-blue-800 py-0.5 px-2 rounded-full">${escapeHtml(activity.type)}</span></h4>
                <p class="text-slate-600 mt-1">${escapeHtml(activity.description)}</p>
            </div>
        `;
    }).join('');

    const emailPanel = document.getElementById('email-panel');
    emailPanel.innerHTML = `
        <div class="bg-slate-100 rounded-lg p-4">
            <p class="font-semibold text-slate-800">Subject: ${escapeHtml(emailDraft.subject || 'Trip Details')}</p>
            <hr class="my-2 border-slate-300">
            <p class="text-slate-700 whitespace-pre-wrap">${escapeHtml(emailDraft.body || 'Email content not available')}</p>
        </div>
    `;

    const resultsContainer = document.getElementById('ai-results-container');
    resultsContainer.classList.add('is-visible');
}

// Export for testing and browser use
if (typeof module !== 'undefined' && module.exports) {
    module.exports = displayAIResults;
    module.exports.escapeHtml = escapeHtml;
}

// Make available globally for browser
if (typeof window !== 'undefined') {
    window.displayAIResults = displayAIResults;
    window.escapeHtml = escapeHtml;
}
