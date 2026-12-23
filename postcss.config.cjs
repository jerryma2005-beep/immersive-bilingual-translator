const tailwindcss = require('tailwindcss');
const autoprefixer = require('autoprefixer');
const remToPx = require('./scripts/postcss-rem-to-px.cjs');

module.exports = {
  plugins: [tailwindcss(), remToPx(), autoprefixer()],
};
