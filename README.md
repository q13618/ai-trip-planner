# AI Trip Planner

An interactive web application that helps users explore United Card benefits and plan their trips with AI-powered suggestions.

## Features

- **United Card Benefits Explorer**: Interactive dashboard showing how United Business Card benefits work with Basic Economy tickets
- **AI Trip Assistant**: Personalized trip planning powered by Google's Gemini AI
  - Packing list generation
  - Activity suggestions based on interests
  - Email draft creation

## Project Structure

```
ai-trip-planner/
├── index.html                          # Main HTML file
├── src/
│   ├── displayAIResults.js            # Function to display AI-generated results
│   └── displayAIResults.test.js       # Comprehensive tests for displayAIResults
├── netlify/
│   └── functions/
│       └── generate-suggestions.js     # Netlify serverless function for AI API calls
└── package.json                        # Project dependencies and scripts
```

## Testing

This project uses [Jest](https://jestjs.io/) for testing with jsdom for DOM manipulation testing.

### Running Tests

```bash
# Install dependencies
npm install

# Run all tests
npm test

# Run tests in watch mode (re-runs on file changes)
npm run test:watch

# Run tests with coverage report
npm run test:coverage
```

### Test Coverage

The `displayAIResults` function has comprehensive test coverage including:

- ✅ Valid data scenarios (complete data, empty arrays, missing optional fields)
- ✅ Invalid data structure validation (null, undefined, wrong types)
- ✅ Packing list validation (missing, null, invalid format)
- ✅ Activities validation (missing, null, invalid format)
- ✅ Email draft validation (missing, null, invalid format)
- ✅ HTML rendering and XSS protection
- ✅ DOM integration
- ✅ Edge cases (empty strings, long text, Unicode/emoji characters)

**Total: 40+ test cases**

### Test File Structure

Tests are located alongside their source files with a `.test.js` extension:
- `src/displayAIResults.js` - Source code
- `src/displayAIResults.test.js` - Test suite

## Development

### Environment Variables

For the AI Trip Assistant to work, you need to set up the following environment variable in Netlify:

- `GEMINI_API_KEY`: Your Google Gemini API key

### Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Run tests to verify everything is working:
   ```bash
   npm test
   ```

3. Open `index.html` in a browser to view the application

### Adding New Tests

When adding new features:

1. Write the feature code in a separate module (e.g., `src/yourFeature.js`)
2. Export the function for testing
3. Create a test file (e.g., `src/yourFeature.test.js`)
4. Write comprehensive tests covering:
   - Valid inputs
   - Invalid inputs
   - Edge cases
   - Error handling

## Technologies Used

- **Frontend**: HTML, CSS (Tailwind CSS), Vanilla JavaScript
- **Charts**: Chart.js
- **Testing**: Jest, jsdom
- **Backend**: Netlify Functions
- **AI**: Google Gemini API

## License

This project is for educational and demonstration purposes.
