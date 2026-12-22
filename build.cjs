// Run npm install, then npm run build from the project directory.
const fs = require('node:fs');
const babel = require('@babel/standalone');
const postcss = require('postcss');
const tailwind = require('tailwindcss');
process.chdir(__dirname);
const source = ['crm.jsx','temp.jsx'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
const config = require('./tailwind.config.cjs');
config.content = ['./temp.jsx','./crm.jsx','./index.html'];
config.safelist = [
    {pattern:/^(bg|text|border)-(slate|blue|indigo|violet|rose|amber|red|green|teal|cyan|emerald|orange|sky)-(50|100|200|400|500|600|700|800|900)$/},
    'shadow-2xs','shadow-xs','backdrop-blur-xs'
];
async function build() {
    const {code} = babel.transform(source, {presets:['react'],sourceType:'script',compact:true,comments:false});
    const {css} = await postcss([tailwind(config)]).process('@tailwind base; @tailwind components; @tailwind utilities;', {from:undefined});
    fs.writeFileSync('utilities.css',css);
    fs.writeFileSync('app.bundle.js',code);
}
build().catch(e => { console.error(e.message.slice(0,1200));process.exitCode=1; });
