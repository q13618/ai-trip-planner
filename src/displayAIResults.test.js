/**
 * @jest-environment jsdom
 */

const displayAIResults = require('./displayAIResults');

describe('displayAIResults', () => {
    let consoleLogSpy;
    let consoleWarnSpy;

    // Mock DOM elements
    beforeEach(() => {
        // Set up DOM
        document.body.innerHTML = `
            <div id="packing-panel"></div>
            <div id="activities-panel"></div>
            <div id="email-panel"></div>
            <div id="ai-results-container"></div>
        `;

        // Spy on console methods
        consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();
        consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    });

    afterEach(() => {
        consoleLogSpy.mockRestore();
        consoleWarnSpy.mockRestore();
    });

    describe('Valid Data Scenarios', () => {
        test('should successfully display complete and valid data', () => {
            const validData = {
                packingList: [
                    {
                        category: 'Clothing',
                        items: ['T-shirts', 'Shorts', 'Jacket']
                    },
                    {
                        category: 'Essentials',
                        items: ['Sunscreen', 'Phone charger']
                    }
                ],
                activities: [
                    {
                        name: 'Space Center Houston',
                        description: 'Visit NASA mission control',
                        type: 'Museum'
                    },
                    {
                        name: 'BBQ Dinner',
                        description: 'Try authentic Texas BBQ',
                        type: 'Food'
                    }
                ],
                emailDraft: {
                    subject: 'Houston Trip Plans',
                    body: 'Looking forward to our trip!'
                }
            };

            displayAIResults(validData);

            // Verify console.log was called
            expect(consoleLogSpy).toHaveBeenCalledWith('Displaying AI results:', validData);

            // Verify packing list rendered correctly
            const packingPanel = document.getElementById('packing-panel');
            expect(packingPanel.innerHTML).toContain('Clothing');
            expect(packingPanel.innerHTML).toContain('T-shirts');
            expect(packingPanel.innerHTML).toContain('Shorts');
            expect(packingPanel.innerHTML).toContain('Essentials');
            expect(packingPanel.innerHTML).toContain('Sunscreen');

            // Verify activities rendered correctly
            const activitiesPanel = document.getElementById('activities-panel');
            expect(activitiesPanel.innerHTML).toContain('Space Center Houston');
            expect(activitiesPanel.innerHTML).toContain('Visit NASA mission control');
            expect(activitiesPanel.innerHTML).toContain('Museum');
            expect(activitiesPanel.innerHTML).toContain('BBQ Dinner');

            // Verify email draft rendered correctly
            const emailPanel = document.getElementById('email-panel');
            expect(emailPanel.innerHTML).toContain('Houston Trip Plans');
            expect(emailPanel.innerHTML).toContain('Looking forward to our trip!');

            // Verify results container is visible
            const resultsContainer = document.getElementById('ai-results-container');
            expect(resultsContainer.classList.contains('is-visible')).toBe(true);
        });

        test('should handle empty arrays gracefully', () => {
            const dataWithEmptyArrays = {
                packingList: [],
                activities: [],
                emailDraft: {
                    subject: 'Test',
                    body: 'Test body'
                }
            };

            displayAIResults(dataWithEmptyArrays);

            const packingPanel = document.getElementById('packing-panel');
            const activitiesPanel = document.getElementById('activities-panel');

            expect(packingPanel.innerHTML).toBe('');
            expect(activitiesPanel.innerHTML).toBe('');
        });

        test('should use default values when email subject is missing', () => {
            const dataWithoutSubject = {
                packingList: [],
                activities: [],
                emailDraft: {
                    body: 'Test body'
                }
            };

            displayAIResults(dataWithoutSubject);

            const emailPanel = document.getElementById('email-panel');
            expect(emailPanel.innerHTML).toContain('Trip Details');
        });

        test('should use default values when email body is missing', () => {
            const dataWithoutBody = {
                packingList: [],
                activities: [],
                emailDraft: {
                    subject: 'Test Subject'
                }
            };

            displayAIResults(dataWithoutBody);

            const emailPanel = document.getElementById('email-panel');
            expect(emailPanel.innerHTML).toContain('Email content not available');
        });
    });

    describe('Invalid Data Structure Validation', () => {
        test('should throw error when data is null', () => {
            expect(() => displayAIResults(null)).toThrow('Invalid data structure received from AI');
        });

        test('should throw error when data is undefined', () => {
            expect(() => displayAIResults(undefined)).toThrow('Invalid data structure received from AI');
        });

        test('should throw error when data is not an object', () => {
            expect(() => displayAIResults('string')).toThrow('Invalid data structure received from AI');
            expect(() => displayAIResults(123)).toThrow('Invalid data structure received from AI');
            expect(() => displayAIResults(true)).toThrow('Invalid data structure received from AI');
        });

        test('should throw error when data is an array', () => {
            expect(() => displayAIResults([])).toThrow('Invalid data structure received from AI');
        });
    });

    describe('Packing List Validation', () => {
        test('should throw error when packingList is missing', () => {
            const dataWithoutPackingList = {
                activities: [],
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithoutPackingList)).toThrow('Packing list data is missing or invalid');
        });

        test('should throw error when packingList is null', () => {
            const dataWithNullPackingList = {
                packingList: null,
                activities: [],
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithNullPackingList)).toThrow('Packing list data is missing or invalid');
        });

        test('should throw error when packingList is not an array', () => {
            const dataWithInvalidPackingList = {
                packingList: 'not an array',
                activities: [],
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithInvalidPackingList)).toThrow('Packing list data is missing or invalid');
        });

        test('should skip invalid categories and log warning', () => {
            const dataWithInvalidCategory = {
                packingList: [
                    {
                        category: 'Valid Category',
                        items: ['Item 1']
                    },
                    null,
                    {
                        category: 'Missing Items'
                        // missing items array
                    },
                    {
                        items: ['Item without category']
                        // missing category
                    },
                    'invalid category'
                ],
                activities: [],
                emailDraft: {}
            };

            displayAIResults(dataWithInvalidCategory);

            // Should have logged warnings for invalid categories
            expect(consoleWarnSpy).toHaveBeenCalledTimes(4);
            expect(consoleWarnSpy).toHaveBeenCalledWith('Invalid category data:', null);

            // Valid category should still be rendered
            const packingPanel = document.getElementById('packing-panel');
            expect(packingPanel.innerHTML).toContain('Valid Category');
            expect(packingPanel.innerHTML).toContain('Item 1');
        });
    });

    describe('Activities Validation', () => {
        test('should throw error when activities is missing', () => {
            const dataWithoutActivities = {
                packingList: [],
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithoutActivities)).toThrow('Activities data is missing or invalid');
        });

        test('should throw error when activities is null', () => {
            const dataWithNullActivities = {
                packingList: [],
                activities: null,
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithNullActivities)).toThrow('Activities data is missing or invalid');
        });

        test('should throw error when activities is not an array', () => {
            const dataWithInvalidActivities = {
                packingList: [],
                activities: { not: 'an array' },
                emailDraft: {}
            };

            expect(() => displayAIResults(dataWithInvalidActivities)).toThrow('Activities data is missing or invalid');
        });

        test('should skip invalid activities and log warning', () => {
            const dataWithInvalidActivities = {
                packingList: [],
                activities: [
                    {
                        name: 'Valid Activity',
                        description: 'A valid activity',
                        type: 'Museum'
                    },
                    null,
                    {
                        name: 'Missing Description',
                        type: 'Food'
                        // missing description
                    },
                    {
                        description: 'Missing Name',
                        type: 'Outdoor'
                        // missing name
                    },
                    {
                        name: 'Missing Type',
                        description: 'No type specified'
                        // missing type
                    },
                    'invalid activity'
                ],
                emailDraft: {}
            };

            displayAIResults(dataWithInvalidActivities);

            // Should have logged warnings for invalid activities
            expect(consoleWarnSpy).toHaveBeenCalledTimes(5);

            // Valid activity should still be rendered
            const activitiesPanel = document.getElementById('activities-panel');
            expect(activitiesPanel.innerHTML).toContain('Valid Activity');
            expect(activitiesPanel.innerHTML).toContain('A valid activity');
            expect(activitiesPanel.innerHTML).toContain('Museum');
        });
    });

    describe('Email Draft Validation', () => {
        test('should throw error when emailDraft is missing', () => {
            const dataWithoutEmailDraft = {
                packingList: [],
                activities: []
            };

            expect(() => displayAIResults(dataWithoutEmailDraft)).toThrow('Email draft data is missing or invalid');
        });

        test('should throw error when emailDraft is null', () => {
            const dataWithNullEmailDraft = {
                packingList: [],
                activities: [],
                emailDraft: null
            };

            expect(() => displayAIResults(dataWithNullEmailDraft)).toThrow('Email draft data is missing or invalid');
        });

        test('should throw error when emailDraft is not an object', () => {
            const dataWithInvalidEmailDraft = {
                packingList: [],
                activities: [],
                emailDraft: 'not an object'
            };

            expect(() => displayAIResults(dataWithInvalidEmailDraft)).toThrow('Email draft data is missing or invalid');
        });

        test('should throw error when emailDraft is an array', () => {
            const dataWithArrayEmailDraft = {
                packingList: [],
                activities: [],
                emailDraft: []
            };

            expect(() => displayAIResults(dataWithArrayEmailDraft)).toThrow('Email draft data is missing or invalid');
        });
    });

    describe('HTML Rendering', () => {
        test('should properly escape HTML in category names', () => {
            const dataWithHTMLInCategory = {
                packingList: [
                    {
                        category: '<script>alert("XSS")</script>',
                        items: ['Item 1']
                    }
                ],
                activities: [],
                emailDraft: {}
            };

            displayAIResults(dataWithHTMLInCategory);

            const packingPanel = document.getElementById('packing-panel');
            // The browser's innerHTML will automatically escape the script tag when rendering
            // Check that the script tag text appears in the content (without executing)
            expect(packingPanel.textContent).toContain('alert("XSS")');
            // Also verify the HTML doesn't contain an actual executable script tag
            expect(packingPanel.innerHTML).not.toContain('<script>');
        });

        test('should properly escape HTML in item names', () => {
            const dataWithHTMLInItems = {
                packingList: [
                    {
                        category: 'Clothing',
                        items: ['<img src=x onerror=alert("XSS")>']
                    }
                ],
                activities: [],
                emailDraft: {}
            };

            displayAIResults(dataWithHTMLInItems);

            const packingPanel = document.getElementById('packing-panel');
            // Check that the img tag text appears in content (as text, not as an actual image element)
            expect(packingPanel.textContent).toContain('img src=x');
            // Verify no actual img element was created
            expect(packingPanel.querySelector('img')).toBeNull();
        });

        test('should handle special characters in data', () => {
            const dataWithSpecialChars = {
                packingList: [
                    {
                        category: 'Items & Accessories',
                        items: ['Item "quoted"', "Item 'apostrophe'", 'Item <>&']
                    }
                ],
                activities: [
                    {
                        name: 'Activity & Event',
                        description: 'Description with "quotes" and <symbols>',
                        type: 'Type & Category'
                    }
                ],
                emailDraft: {
                    subject: 'Subject with & symbols',
                    body: 'Body with "quotes" and <tags>'
                }
            };

            displayAIResults(dataWithSpecialChars);

            const packingPanel = document.getElementById('packing-panel');
            const activitiesPanel = document.getElementById('activities-panel');
            const emailPanel = document.getElementById('email-panel');

            expect(packingPanel.textContent).toContain('Items & Accessories');
            expect(activitiesPanel.textContent).toContain('Activity & Event');
            expect(emailPanel.textContent).toContain('Subject with & symbols');
        });

        test('should render multiple packing categories correctly', () => {
            const dataWithMultipleCategories = {
                packingList: [
                    { category: 'Category 1', items: ['A', 'B'] },
                    { category: 'Category 2', items: ['C', 'D'] },
                    { category: 'Category 3', items: ['E', 'F'] }
                ],
                activities: [],
                emailDraft: {}
            };

            displayAIResults(dataWithMultipleCategories);

            const packingPanel = document.getElementById('packing-panel');
            expect(packingPanel.innerHTML).toContain('Category 1');
            expect(packingPanel.innerHTML).toContain('Category 2');
            expect(packingPanel.innerHTML).toContain('Category 3');
            expect(packingPanel.querySelectorAll('.mb-4').length).toBe(3);
        });

        test('should render multiple activities correctly', () => {
            const dataWithMultipleActivities = {
                packingList: [],
                activities: [
                    { name: 'Activity 1', description: 'Desc 1', type: 'Type 1' },
                    { name: 'Activity 2', description: 'Desc 2', type: 'Type 2' },
                    { name: 'Activity 3', description: 'Desc 3', type: 'Type 3' }
                ],
                emailDraft: {}
            };

            displayAIResults(dataWithMultipleActivities);

            const activitiesPanel = document.getElementById('activities-panel');
            expect(activitiesPanel.innerHTML).toContain('Activity 1');
            expect(activitiesPanel.innerHTML).toContain('Activity 2');
            expect(activitiesPanel.innerHTML).toContain('Activity 3');
        });
    });

    describe('DOM Integration', () => {
        test('should add is-visible class to results container', () => {
            const validData = {
                packingList: [],
                activities: [],
                emailDraft: {}
            };

            const resultsContainer = document.getElementById('ai-results-container');
            expect(resultsContainer.classList.contains('is-visible')).toBe(false);

            displayAIResults(validData);

            expect(resultsContainer.classList.contains('is-visible')).toBe(true);
        });

        test('should update innerHTML of all three panels', () => {
            const validData = {
                packingList: [{ category: 'Test', items: ['Item'] }],
                activities: [{ name: 'Act', description: 'Desc', type: 'Type' }],
                emailDraft: { subject: 'Subj', body: 'Body' }
            };

            const packingPanel = document.getElementById('packing-panel');
            const activitiesPanel = document.getElementById('activities-panel');
            const emailPanel = document.getElementById('email-panel');

            expect(packingPanel.innerHTML).toBe('');
            expect(activitiesPanel.innerHTML).toBe('');
            expect(emailPanel.innerHTML).toBe('');

            displayAIResults(validData);

            expect(packingPanel.innerHTML).not.toBe('');
            expect(activitiesPanel.innerHTML).not.toBe('');
            expect(emailPanel.innerHTML).not.toBe('');
        });
    });

    describe('Edge Cases', () => {
        test('should handle empty string values', () => {
            const dataWithEmptyStrings = {
                packingList: [
                    { category: '', items: [''] }
                ],
                activities: [
                    { name: '', description: '', type: '' }
                ],
                emailDraft: { subject: '', body: '' }
            };

            displayAIResults(dataWithEmptyStrings);

            // Empty strings should still pass validation but render as empty
            const packingPanel = document.getElementById('packing-panel');
            const activitiesPanel = document.getElementById('activities-panel');
            const emailPanel = document.getElementById('email-panel');

            expect(packingPanel).toBeDefined();
            expect(activitiesPanel).toBeDefined();
            expect(emailPanel).toBeDefined();
        });

        test('should handle very long text values', () => {
            const longText = 'A'.repeat(10000);
            const dataWithLongText = {
                packingList: [
                    { category: longText, items: [longText] }
                ],
                activities: [
                    { name: longText, description: longText, type: longText }
                ],
                emailDraft: { subject: longText, body: longText }
            };

            expect(() => displayAIResults(dataWithLongText)).not.toThrow();

            const packingPanel = document.getElementById('packing-panel');
            expect(packingPanel.textContent.length).toBeGreaterThan(10000);
        });

        test('should handle Unicode and emoji characters', () => {
            const dataWithUnicode = {
                packingList: [
                    { category: '旅行 🎒', items: ['衣服 👕', '鞋子 👟'] }
                ],
                activities: [
                    { name: 'Café ☕', description: 'Enjoy café', type: 'Food 🍴' }
                ],
                emailDraft: { subject: 'Trip 🌍', body: 'Have fun! 😊' }
            };

            displayAIResults(dataWithUnicode);

            const packingPanel = document.getElementById('packing-panel');
            const activitiesPanel = document.getElementById('activities-panel');
            const emailPanel = document.getElementById('email-panel');

            expect(packingPanel.textContent).toContain('旅行 🎒');
            expect(activitiesPanel.textContent).toContain('Café ☕');
            expect(emailPanel.textContent).toContain('Trip 🌍');
        });
    });
});
