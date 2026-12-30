// NEXT_FONT_GOOGLE_MOCKED_RESPONSES replaces Google's CSS at build time.
// Local sources also keep the font loader from requesting binary assets.
module.exports = {
  'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap':
    "@font-face { font-family: 'Space Grotesk'; font-weight: 300 700; src: local('Arial'); }",
  'https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap':
    "@font-face { font-family: 'Space Mono'; font-weight: 400 700; src: local('Courier New'); }",
};
