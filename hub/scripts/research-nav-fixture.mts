// Loopback-only visual fixture. Real navigation components, no account or data services.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { build } from 'esbuild'

const bundled = await build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
    import {ResearchBoardTabs} from './src/components/layout/ResearchBoardTabs';
    import {MobileResearchPicker} from './src/components/layout/MobileResearchPicker';
    import {ResearchPlayerIdentity} from './src/components/research/ResearchPlayerIdentity';
    import {ResearchSectionNav} from './src/components/research/ResearchSectionNav';
    import {ResearchNavGroup} from './src/components/layout/ResearchNavGroup';
    import {PlayerAvatar} from './src/app/the-paint/PaintVisuals';
    import {SidelinePlayerAvatar} from './src/app/the-sideline/SidelinePlayerAvatar';
    import {PaintBookSelect} from './src/app/the-paint/PaintEntitySelect';
    import {Activity,BookOpen,Layers3,Target,TrendingUp,ChartNoAxesCombined} from 'lucide-react';
    const panels=[{value:'trends',label:'Overview',icon:<ChartNoAxesCombined/>},{value:'tracking',label:'Game tracking',icon:<Activity/>},{value:'ladder',label:'Ladders',icon:<Layers3/>},{value:'movement',label:'Market Story',icon:<TrendingUp/>},{value:'court',label:'Shots',icon:<Target/>},{value:'markets',label:'All odds',icon:<BookOpen/>}];
    function PlayerReview(){const [tab,setTab]=useState('trends'),[book,setBook]=useState('fanduel');return <section aria-label="Player components"><ResearchPlayerIdentity name="Nickeil Alexander-Walker" primary="#e03a3e" secondary="#c1d32f" meta="ATL · G · #7" artwork={<PlayerAvatar large player={{id:181,team:{abbreviation:'ATL'},headshot:'https://a.espncdn.com/i/headshots/nba/players/full/4066336.png'}}/>}><span>vs Philadelphia 76ers</span><span>Questionable · Left knee</span></ResearchPlayerIdentity><div style={{padding:'0 12px 12px'}}><PaintBookSelect showLabel label="Player sportsbook" value={book} onChange={setBook} books={['fanduel','novig','prophetx']}/></div><ResearchSectionNav presentation="rail" label="Player research view" value={tab} onChange={setTab} items={panels}/><output aria-label="Selected player view">{tab}</output><ResearchPlayerIdentity name="Carnell Tate" primary="#4b92db" secondary="#b71930" meta="TEN · WR · #14" artwork={<SidelinePlayerAvatar rookie team={{abbr:'TEN',name:'Tennessee Titans',color:'#4b92db',color2:'#b71930',logo:null}} player={{name:'Carnell Tate'}}/>}><span>Q · Questionable · Knee</span><time>Reported Dec 3, 2026</time></ResearchPlayerIdentity></section>}
    function Fixture(){const [nba,setNba]=useState('research'),[nfl,setNfl]=useState(''),[sport,setSport]=useState('nba'),[open,setOpen]=useState(false),[light,setLight]=useState(false);
      return <main><h1>Local navigation review</h1><p>Isolated components; no member accounts or odds requests.</p>
      <button onClick={()=>{document.documentElement.dataset.theme=light?'dark':'light';setLight(!light)}}>Use {light?'dark':'light'} theme</button>
      <section><h2>The Court</h2><ResearchBoardTabs sport="NBA" value={nba} onSelect={setNba}/><output aria-label="Selected NBA workspace">{nba}</output></section>
      <section><h2>The Sideline</h2><ResearchBoardTabs sport="NFL" value={nfl} onSelect={setNfl}/><output aria-label="Selected NFL workspace">{nfl||'sideline'}</output></section>
      <PlayerReview/>
      <aside><ResearchNavGroup label="Boards" active><a href="#nba">First Basket</a></ResearchNavGroup><ResearchNavGroup label="Matchups" active={false}><a href="#nfl">Matchup Lab</a></ResearchNavGroup></aside>
      <button onClick={()=>setOpen(true)}>Open research chooser</button>
      {open&&<MobileResearchPicker path="/the-paint" sport={sport} nflAccess nbaAccess mlbAccess hasUltimate onSport={setSport} onClose={()=>setOpen(false)}/>}</main>}
    createRoot(document.getElementById('root')).render(<Fixture/>);` },
  bundle: true, write: false, outdir: '.artifacts/research-nav-fixture', platform: 'browser', format: 'iife', jsx: 'automatic', tsconfig: 'tsconfig.json',
  define: { 'process.env.NODE_ENV': '"development"' },
  plugins: [{ name: 'local-navigation-boundaries', setup(b) {
    const stubs: Record<string,string> = {
      'next/navigation': 'export const useRouter=()=>({push(){}});export const useSearchParams=()=>new URLSearchParams("view=research&game=exact-game&date=2026-12-02&book=fanduel&mode=pregame")',
      'next/link': 'import React from "react";export default function Link({prefetch,...props}){return <a {...props}/>}',
      '@/components/ui/SafeImage': 'import React from "react";export function SafeImage({fallback,...props}){return <img {...props}/>}',
    }
    b.onResolve({filter:/^(next\/|@\/components\/ui\/SafeImage)/},a=>a.path in stubs?{path:a.path,namespace:'fixture'}:undefined)
    b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:process.cwd()}))
  }}],
})
const js = bundled.outputFiles.find(file=>file.path.endsWith('.js'))!.text
const css = bundled.outputFiles.find(file=>file.path.endsWith('.css'))!.text
const framework = readFileSync(resolve('src/app/framework.css'),'utf8')
createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('content-type','text/javascript');res.end(js);return}
  if(req.url==='/app.css'){res.setHeader('content-type','text/css');res.end(framework+'\n'+css+'\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text-1);font-family:Arial,sans-serif}main{padding:16px;max-width:960px;margin:auto}main>section{margin:24px 0;padding:12px;border:1px solid var(--border);border-radius:12px}button{font:inherit;min-height:44px;cursor:pointer}output{display:block;margin-top:12px;color:var(--text-2)}');return}
  const url=new URL(req.url??'/','http://127.0.0.1:4192'),publicRoot=resolve('public'),asset=resolve(publicRoot,'.'+url.pathname)
  if(asset.startsWith(publicRoot+sep)&&existsSync(asset)&&statSync(asset).isFile()){res.setHeader('content-type',asset.endsWith('.svg')?'image/svg+xml':asset.endsWith('.png')?'image/png':'image/webp');res.end(readFileSync(asset));return}
  res.setHeader('content-type','text/html; charset=utf-8')
  res.end('<!doctype html><html lang="en" data-theme="dark"><head><title>Local SlipSurge navigation review</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>')
}).listen(4192,'127.0.0.1',()=>console.log('Local navigation fixture: http://127.0.0.1:4192'))
