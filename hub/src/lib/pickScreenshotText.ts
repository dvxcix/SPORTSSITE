import { SPORTSBOOKS,canonicalSportsbook } from './sportsbooks'
import { composeListedPick,pickRecordKey,type ComposedPick,type PickGame,type PickOffer,type PickSport } from './pickComposerTypes'

export type ScreenshotSelection={id:string;text:string;marketText:string;family:string;period:string|null;matchup:string|null;side:PickOffer['side']|null;line:number|null;price:number|null}
export type ScreenshotDraft={book:string|null;sport:PickSport|null;selections:ScreenshotSelection[]}
export const scanWords=(text:string)=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const rules:[string,string[]][]=[
 ['rushing_receiving_yards',['rushing receiving yards','rushing and receiving yards','rush rec yards','rush receiving yards']],
 ['points_rebounds_assists',['points rebounds assists','pts reb ast','pra']],['points_rebounds',['points rebounds','pts reb']],
 ['points_assists',['points assists','pts ast']],['rebounds_assists',['rebounds assists','reb ast']],['steals_blocks',['steals blocks','steals and blocks']],
 ['first_td',['first touchdown scorer','1st touchdown scorer','first touchdown','1st touchdown','first td','1st td']],
 ['passing_touchdowns',['passing touchdowns','passing tds','pass touchdowns','pass tds']],
 ['anytime_td',['any time touchdown scorer','anytime touchdown scorer','anytime touchdown','any time touchdown','score a touchdown','record a touchdown','anytime td','touchdown scorer']],
 ['passing_yards',['passing yards','pass yards','passing yds','pass yds']],['rushing_yards',['rushing yards','rush yards','rushing yds','rush yds']],
 ['receiving_yards',['receiving yards','reception yards','receiving yds','recv yards','rec yards','rec yds']],['receptions',['receptions','catches']],
 ['tackles_assists',['tackles and assists','tackles assists','combined tackles']],['interceptions',['interceptions thrown','passing interceptions','interceptions']],['sacks',['sacks']],
 ['threes',['three pointers made','3 pointers made','three pointers','3 pointers','threes made','threes','3pm']],
 ['first_field_goal',['first field goal scorer','first field goal','first basket excluding free throws','first basket excl ft']],
 ['first_basket_including_ft',['first basket including free throws','first basket incl ft','first basket including ft']],
 ['first_basket',['first basket','1st basket']],['double_double',['double double']],['triple_double',['triple double']],
 ['points',['points scored','player points','points','pts']],['rebounds',['total rebounds','rebounds','reb']],['assists',['total assists','assists','ast']],
 ['blocks',['blocks']],['steals',['steals']],['home_runs',['to hit a home run','home runs','home run']],['strikeouts',['pitcher strikeouts','strikeouts']],
 ['total_bases',['total bases']],['hits',['hits']],['rbi',['runs batted in','rbis','rbi']],['moneyline',['moneyline','money line']],['spread',['point spread','spread']],
]
export function screenshotMarket(text:string) {
 const words=' '+scanWords(text)+' '
 return rules.find(([,aliases])=>aliases.some(alias=>words.includes(' '+alias+' ')))?.[0]??null
}
export function screenshotPeriod(text:string) {
 const words=' '+scanWords(text)+' '
 return ([['1H',['1st half','first half','1h']],['2H',['2nd half','second half','2h']],['1Q',['1st quarter','first quarter','1q']],['2Q',['2nd quarter','second quarter','2q']],['3Q',['3rd quarter','third quarter','3q']],['4Q',['4th quarter','fourth quarter','4q']]] as const).find(([,aliases])=>aliases.some(alias=>words.includes(' '+alias+' ')))?.[0]??null
}
function sideLine(text:string):[PickOffer['side']|null,number|null] {
 const over=text.match(/(?:^|[^a-z])(over|under|higher|lower|more(?:\s+than)?|less(?:\s+than)?|[ou])\s*(\d{1,4}(?:\.\d+)?)\b/i)
 if(over)return [/^(over|higher|more|o$)/i.test(over[1])?'over':'under',Number(over[2])]
 const plus=text.match(/(?:^|[^a-z\d+\-])(\d{1,4}(?:\.\d+)?)\s*\+(?!\d)/i)
 return plus?['milestone',Number(plus[1])]:[null,null]
}
function price(text:string) {const match=text.replace(/[−–]/g,'-').match(/(?:^|[^a-z\d.$+\-])([+\-]\s*\d{3,7})(?![\d.])/i);return match?Number(match[1].replace(/\s/g,'')):null}
function matchup(text:string) {return /^[a-z][^@$]+?\s+(?:@|at|vs\.?)\s+[a-z].+$/i.test(text)&&!scanWords(text).includes('payout')}
const noise=/\b(parlay|payout|stake|wager|singles|balance|cash out|clear all|bet slip|betslip|place bet|same game|to win)\b/
function context(text:string) {const words=scanWords(text);return !screenshotMarket(text)&&!matchup(text)&&!noise.test(words)&&!SPORTSBOOKS.some(book=>words.replace(/ /g,'').startsWith(scanWords(book.label).replace(/ /g,'')))}
function named(text:string) {
 let words=' '+scanWords(text)+' '
 for(const alias of rules.flatMap(([,aliases])=>aliases).sort((a,b)=>b.length-a.length))words=words.replaceAll(' '+alias+' ',' ')
 return words.split(' ').filter(word=>/^[a-z]{2,}$/.test(word)&&!['over','under','higher','lower','more','less','than','half','quarter','first','second','third','fourth'].includes(word)).length>=2
}

/** Treat recognized text as untrusted text, never instructions, URLs or identifiers. */
export function parsePickScreenshot(text:string):ScreenshotDraft {
 const rows=text.slice(0,30_000).split(/\r?\n/).map(row=>row.trim()).filter(Boolean),all=scanWords(text)
 const compact=all.replace(/ /g,''),books=[...new Set(SPORTSBOOKS.filter(book=>book.key==='stake'?/\bstake[.\s]+(?:us|com)\b/i.test(text):book.key==='circa'?/\bcirca(?:\s+sports)?\b/i.test(text):compact.includes(scanWords(book.label).replace(/ /g,''))).map(book=>canonicalSportsbook(book.key)))]
 const sport:PickSport|null=/\bnfl\b|touchdown|rushing yards|receiving yards|passing yards/.test(all)?'NFL':/\bnba\b|rebounds|three pointers|threes/.test(all)?'NBA':/\bmlb\b|strikeouts|home run/.test(all)?'MLB':null
 const selections:ScreenshotSelection[]=[],occupied=new Set<number>();let game:string|null=null
 for(let i=0;i<rows.length;i++) {
  if(matchup(rows[i]))game=rows[i]
  const family=screenshotMarket(rows[i]);if(!family)continue
  let start=i,end=i,value=rows[i]
  if(i>0&&!occupied.has(i-1)&&context(rows[i-1])&&(!named(value)||(sideLine(value)[1]==null&&sideLine(rows[i-1])[1]!=null))){start=i-1;value=rows[start]+' '+value}
  const following=rows[i+1]
  const detail=following&&(price(following)!=null||(sideLine(value)[1]==null&&sideLine(following)[1]!=null))
  if(following&&context(following)&&(!named(value)||(!named(following)&&detail))){end=i+1;value+=' '+rows[end]}
  const binary=['anytime_td','first_td','first_basket','first_field_goal','first_basket_including_ft','home_runs','double_double','triple_double'].includes(family),[side,line]=sideLine(value)
  selections.push({id:String(i),text:rows.slice(start,end+1).join('\n'),marketText:rows[i],family,period:screenshotPeriod(value),matchup:game,side:side??(binary?'milestone':null),line:line??(binary?0.5:null),price:price(value)})
  for(let n=start;n<=end;n++)occupied.add(n)
 }
 return {book:books.length===1?books[0]:null,sport,selections}
}

function gameMatches(text:string|null,game:PickGame) {
 if(!text)return true
 const parts=text.split(/\s+(?:@|at|vs\.?)\s+/i)
 if(parts.length!==2)return false
 return parts.every((part,index)=>{const fragment=scanWords(part).replace(/\s+\d.*$/,''),full=scanWords(index?game.homeTeam:game.awayTeam),abbr=scanWords(index?game.homeAbbr:game.awayAbbr);return fragment===full||fragment===abbr||fragment.endsWith(' '+full)})
}
export function screenshotPlayers(source:ScreenshotSelection,games:PickGame[]) {
 const words=' '+scanWords(source.text)+' '
 return games.filter(game=>game.status==='Preview'&&gameMatches(source.matchup,game)).flatMap(game=>game.players.filter(player=>words.includes(' '+scanWords(player.name)+' ')).map(player=>({game,player})))
}
export function resolveScreenshotSelection(source:ScreenshotSelection,games:PickGame[],sport:PickSport,book:string):ComposedPick|null {
 if(!book||source.side==null||source.line==null)return null
 const matches=new Map<string,ComposedPick>()
 for(const {game,player} of screenshotPlayers(source,games))for(const market of player.markets) {
  if(market.line!==source.line||screenshotMarket(market.label)!==source.family||screenshotPeriod(market.label)!==source.period)continue
  for(const offer of market.offers)if(canonicalSportsbook(offer.vendor)===canonicalSportsbook(book)&&offer.side===source.side) {
   const leg=composeListedPick(sport,game,player,market,offer),key=pickRecordKey(leg)
   if(matches.has(key)&&matches.get(key)?.odds!==leg.odds)return null
   matches.set(key,leg)
  }
 }
 return matches.size===1?[...matches.values()][0]:null
}
