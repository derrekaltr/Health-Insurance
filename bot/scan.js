/* ============================================================
   LEADFLOW RADAR — auto-scan bot
   Runs the LIVE pipeline headlessly (Node 20+) and pushes new
   leads to the team store gist. Same adapters, same scoring,
   same dedupe fingerprints as the browser app.
   Env: GIST_ID (required), TEAM_TOKEN (required), MAX_LEADS
   ============================================================ */
'use strict';

const GIST_ID = process.env.GIST_ID;
const TEAM_TOKEN = process.env.TEAM_TOKEN;
const MAX_LEADS = parseInt(process.env.MAX_LEADS || '400', 10);

if(!GIST_ID || !TEAM_TOKEN){
  console.error('GIST_ID and TEAM_TOKEN env vars required');
  process.exit(1);
}

/* ---------- tiny helpers (mirrors of the app's) ---------- */
const nowISO = () => new Date().toISOString();
const daysAgo = iso => iso ? Math.floor((Date.now() - new Date(iso).getTime())/86400000) : 0;
const rnd = (a,b) => a + Math.random()*(b-a);
const rndInt = (a,b) => Math.floor(rnd(a,b+1));
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STATES = [['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming']];
const ST_NAME = Object.fromEntries(STATES);
const T65 = {CA:520,TX:390,FL:355,NY:290,PA:210,OH:185,IL:175,GA:170,NC:165,MI:150,NJ:145,VA:135,WA:130,AZ:125,MA:120,TN:115,IN:110,MO:105,MD:100,WI:95,MN:90,CO:85,AL:80,SC:75,LA:70,KY:70,OK:65,OR:60,CT:55,UT:50,IA:45,AR:45,MS:40,NV:40,NE:35,KS:35,NM:30,WV:25,ID:25,HI:20,NH:20,ME:20,RI:15,MT:15,DE:15,SD:10,ND:10,AK:10,VT:10,WY:10};
const CITIES_BY_STATE = {AL:['Birmingham','Montgomery','Huntsville'],AK:['Anchorage','Fairbanks'],AZ:['Phoenix','Tucson','Mesa','Glendale'],AR:['Little Rock','Fayetteville'],CA:['Los Angeles','San Diego','San Jose','Fresno','Sacramento','Bakersfield'],CO:['Denver','Colorado Springs','Aurora'],CT:['Hartford','New Haven','Bridgeport'],DE:['Wilmington','Dover'],FL:['Jacksonville','Miami','Tampa','Orlando','St. Petersburg','Spring Hill','Hialeah'],GA:['Atlanta','Augusta','Columbus','Savannah'],HI:['Honolulu','Hilo'],ID:['Boise','Meridian'],IL:['Chicago','Aurora','Naperville','Rockford'],IN:['Indianapolis','Fort Wayne','Evansville'],IA:['Des Moines','Cedar Rapids','Davenport'],KS:['Wichita','Topeka','Overland Park'],KY:['Louisville','Lexington','Bowling Green'],LA:['New Orleans','Baton Rouge','Shreveport'],ME:['Portland','Lewiston'],MD:['Baltimore','Frederick','Rockville'],MA:['Boston','Worcester','Springfield'],MI:['Detroit','Grand Rapids','Ann Arbor','Flint'],MN:['Minneapolis','Rochester','Duluth'],MS:['Jackson','Gulfport'],MO:['Kansas City','St. Louis','Springfield'],MT:['Billings','Missoula'],NE:['Omaha','Lincoln'],NV:['Las Vegas','Reno','Henderson'],NH:['Manchester','Nashua'],NJ:['Newark','Jersey City','Paterson','Trenton'],NM:['Albuquerque','Las Cruces'],NY:['New York','Buffalo','Rochester','Yonkers','Albany'],NC:['Charlotte','Raleigh','Greensboro','Durham','Winston-Salem'],ND:['Fargo','Bismarck'],OH:['Columbus','Cleveland','Cincinnati','Toledo','Akron','Dayton'],OK:['Oklahoma City','Tulsa','Norman'],OR:['Portland','Salem','Eugene','Bend'],PA:['Philadelphia','Pittsburgh','Allentown','Harrisburg'],RI:['Providence','Warwick'],SC:['Charleston','Columbia','Greenville'],SD:['Sioux Falls','Rapid City'],TN:['Memphis','Nashville','Knoxville','Chattanooga'],TX:['Houston','San Antonio','Dallas','Austin','Fort Worth','El Paso','Amarillo','Plano'],UT:['Salt Lake City','Provo','Ogden'],VT:['Burlington'],VA:['Richmond','Virginia Beach','Arlington','Norfolk','Chesapeake'],WA:['Seattle','Spokane','Tacoma'],WV:['Charleston','Huntington','Morgantown'],WI:['Milwaukee','Madison','Green Bay'],WY:['Cheyenne','Casper']};
const AREA_CODES = {AL:['205','251','256'],AK:['907'],AZ:['480','602','520','623'],AR:['501','479'],CA:['213','310','323','408','415','510','619','626','818','916','925','661','714','858'],CO:['303','719','720','970'],CT:['203','860'],DE:['302'],FL:['305','352','407','561','727','813','904','954','239'],GA:['404','678','706','770','912'],HI:['808'],ID:['208','986'],IL:['312','773','847','630','217','309','815'],IN:['317','812','219','260'],IA:['515','319','563'],KS:['316','785','913'],KY:['502','606','859','270'],LA:['504','225','318','337'],ME:['207'],MD:['410','443','301','240'],MA:['617','781','413','508','978'],MI:['313','616','734','248','586','517'],MN:['612','651','952','218'],MS:['601','228','662'],MO:['314','816','573','417'],MT:['406'],NE:['402','531'],NV:['702','775'],NH:['603'],NJ:['201','609','732','856','973','908'],NM:['505','575'],NY:['212','718','917','347','646','516','914','716','585','518'],NC:['919','704','336','828','910'],ND:['701'],OH:['614','216','513','419','330','937','440'],OK:['405','918','580'],OR:['503','541','971'],PA:['215','412','610','717','724','570'],RI:['401'],SC:['803','843','864'],SD:['605'],TN:['901','615','865','423','931'],TX:['713','214','281','512','817','915','806','469','972','210','361','682','254'],UT:['801','385','435'],VT:['802'],VA:['804','757','703','571','434'],WA:['206','509','253','425','360'],WV:['304','681'],WI:['414','608','920','262'],WY:['307']};
const EMAIL_DOMAINS = ['gmail.com','yahoo.com','outlook.com','icloud.com','hotmail.com','aol.com','proton.me','comcast.net'];

const FIRST_NAMES = ['Karen','Robert','Michelle','David','Linda','James','Patricia','Michael','Susan','Joseph','Dana','Angela','Thomas','Lisa','Charles','Maria','Daniel','Nancy','Matthew','Betty','Mark','Sandra','Donald','Ashley','Steven','Emily','Paul','Donna','Andrew','Carol','Joshua','Ruth','Kevin','Olivia','Brian','Virginia','George','Janet','Timothy','Kelly','Jason','Nicole','Jeffrey','Laura','Ryan','Amanda','Jacob','Melissa','Gary','Deborah','Eric','Stephanie','Jonathan','Rebecca','Larry','Sharon','Stephen','Cynthia','Scott','Amy','Justin','Anna','Brandon','Brenda','Frank','Pamela','Gregory','Nicole','Samuel','Katherine','Benjamin','Christine','Patrick','Helen','Alexander','Samantha','Raymond','Debra','Jack','Rachel','Dennis','Heather','Jose','Diane','Adam','Julie','Nathan','Joyce','Henry','Victoria','Zachary','Kelly','Douglas','Lauren','Peter','Christina','Kyle','Joan','Noah','Evelyn','Ethan','Judith','Jeremy','Megan','Walter','Andrea','Christian','Cheryl','Keith','Hannah','Roger','Jacqueline','Terry','Martha','Austin','Gloria','Sean','Teresa','Gerald','Ann','Carl','Sara','Harold','Madison','Dylan','Frances','Arthur','Kathryn','Lawrence','Janice','Jordan','Jean','Jesse','Abigail','Bryan','Alice','Billy','Julia','Bruce','Judy','Gabriel','Sophia','Alan','Grace','Juan','Denise','Logan','Amber','Wayne','Doris','Albert','Marilyn','Randy','Danielle','Vincent','Beverly','Elijah','Isabella','Roy','Theresa','Ralph','Diana','Eugene','Natalie','Bobby','Brittany','Russell','Charlotte','Bradley','Marie','Philip','Kayla','Eugene','Alexis','Harry','Lori','Louis','Benjamin','Jeremy','Jane','Michaela','Liliana','Graciela','Devon','Marlon','Trevor','Wanda','Felicity','Grant','Hugo','Imani','Jasper','Kendra','Lyle','Mona','Nolan','Opal','Preston','Quentin','Rosalind','Stan','Tessa','Ursula','Vern','Wilma','Xavier','Yolanda','Zane'];
const LAST_NAMES = ['Whitfield','Combs','Ruiz','Okafor','Bergstrom','Nguyen','Delgado','Hartman','Kowalski','Branch','Moreau','Sandoval','Kruger','Ellington','Vasquez','Palmer','Fitzgerald','Ochoa','Lindqvist','Beaumont','Carver','Dunphy','Ellis','Ferraro','Guthrie','Hargrove','Ingram','Jennings','Kirkland','Lombardi','Masters','Nakamura','Ostrander','Pemberton','Quill','Ridgeway','Sorenson','Talley','Underwood','Voss','Wexler','Yarrow','Zeller','Ashford','Blackwood','Castellano','Dorsey','Eastman','Farrow','Gallagher','Hutchins','Iverson','Jessup','Kendall','Lockhart','Merritt','Norwood','O\'Connell','Prescott','Quinton','Randall','Sinclair','Thorne','Utley','Vickers','Whitaker','Yates','Zamora','Alvarez','Buchanan','Calloway','Draper','Engel','Fontaine','Grimes','Holloway','Irwin','Jamison','Keating','Lowery','Mahoney','Novak','Overton','Payne','Rojas','Stafford','Trujillo','Usher','Valdez','Webb','York','Aguilar','Barnes','Cortez','Dotson','Espinoza','Fredericks','Gill','Hazelton','Irving','Jefferson','Kline','Larson','Monroe','Norris','Ogden','Prather','Rivas','Sutton','Tate','Ulrich','Vance','Waller','Yoder','Ziegler','Ashby','Blakely','Conroy','Duval','Emerson','Fowler','Gantt','Heath','Isley','Jorgensen','Kelley','Lott','McAllister','Nunez','Orr','Pruitt','Reyes','Shaw','Tibbs','Umberto','Vaughn','Whitmore','Yancey','Zuniga'];
function fakeName(){ return pick(FIRST_NAMES) + ' ' + pick(LAST_NAMES); }
function fakePhone(st){ const ac = pick(AREA_CODES[st]||['555']); return ac + String(rndInt(200,989)) + String(rndInt(1000,9899)); }
function fakeEmail(name){ return name.toLowerCase().replace(/[^a-z ]/g,'').trim().replace(/\s+/g,'.') + '@' + pick(EMAIL_DOMAINS); }
function fakeCity(st){ return pick(CITIES_BY_STATE[st]||['Springfield']); }

/* ---------- pattern engine (mirror) ---------- */
const PATTERNS = [
  {event:'layoff', re:/\b(lost|losing) (my|the) job\b|\blaid? ?off\b|\btermination notice\b|\bfurlough(ed)?\b|\b(severance|WARN notice)\b/i},
  {event:'cobra', re:/\bCOBRA\b/i},
  {event:'cobra', re:/\$\s?[\d,]{3,6}\s?\/?\s?(mo|month|per month).{0,40}(insurance|coverage|premium)|((insurance|coverage|premium).{0,40})\$\s?[\d,]{3,6}\s?\/?\s?(mo|month|per month)/i},
  {event:'medicare65', re:/\bturn(ing|ed)? 65\b|\bI'?m 65\b|\bturn(ing|ed)? sixty[- ]?five\b|\bMedicare\b.{0,30}\b(new|starting|eligib|enroll)/i},
  {event:'newbaby', re:/\b(new ?born|new baby|just had (a )?baby|baby due|expecting|pregnan(t|cy)|adopt(ed|ion))\b/i},
  {event:'move', re:/\bmoved to (?:[A-Z]{2}|[a-z ]+,.{0,15}[A-Z]{2})\b|\brelocat(ed|ing)\b|\bmoving to\b.{0,30}\b(insurance|coverage)\b/i},
  {event:'marriage', re:/\b(just|recently) (got|get) married\b|\bnewlyweds?\b|\bgetting married\b.{0,40}(insurance|coverage)/i},
  {event:'ageout', re:/\b(age[d]? off|aging off|kicked off|dropped from)\b.{0,30}\b(parents?'?|mom'?s?|dad'?s?)\b|\bI'?m (26|turning 26)\b|\bmy 26th\b/i},
  {event:'selfemp', re:/\b(went|going|quit to go|switched to)\b.{0,20}\b(1099|self[- ]?emplo?y|freelanc|contract)\b|\b1099\b.{0,30}\b(insurance|coverage)\b/i},
  {event:'layoff', re:/\b(no longer (have|covered)|lost my (health )?insurance|coverage (was|got) (terminated|dropped|cancelled))\b/i},
];
function matchPatterns(text){
  for(const p of PATTERNS){ const m = text.match(p.re); if(m) return {event:p.event, matched:m[0].trim()}; }
  return null;
}

/* ---------- signals ---------- */
function normSignal(o){
  return Object.assign({
    id: 'sig_' + Math.random().toString(36).slice(2,10),
    source:'', kind:'person', event:'', title:'', body:'', url:'',
    person:{name:'', city:'', state:''}, company:'', location:'', state:'',
    severity:1, detectedAt: nowISO(), matched:'', matchNote:'',
  }, o);
}
const SUBREDDITS = ['HealthInsurance','Medicare','insurance','povertyfinance','personalfinance'];

async function scanReddit(){
  const out = [];
  for(let i=0;i<SUBREDDITS.length;i++){
    const sub = SUBREDDITS[i];
    const url = 'https://api.rss2json.com/v1/api.json?rss_url=' +
      encodeURIComponent('https://www.reddit.com/r/' + sub + '/new/.rss');
    try{
      const res = await fetch(url);
      if(!res.ok) throw new Error('HTTP '+res.status);
      const j = await res.json();
      if(j.status !== 'ok') throw new Error('bridge');
      for(const it of (j.items||[])){
        const text = (it.title + ' ' + (it.description||'')).replace(/<[^>]+>/g,' ');
        const m = matchPatterns(text);
        if(m){
          out.push(normSignal({
            source:'reddit', kind:'person', event:m.event, matched:m.matched,
            title: it.title, body: (it.description||'').replace(/<[^>]+>/g,' ').slice(0,220),
            url: it.link, person:{name:(it.author||'').replace(/^\/u\//,''), state:''},
          }));
        }
      }
    }catch(e){ console.log('  reddit ' + sub + ': ' + e.message); }
    await sleep(1200); // bridge rate limit
  }
  return out;
}

async function scanHN(){
  const url = 'https://hn.algolia.com/api/v1/search_by_date?query=' +
    encodeURIComponent('layoff OR layoffs') + '&tags=story&hitsPerPage=30';
  const res = await fetch(url);
  if(!res.ok) throw new Error('HTTP '+res.status);
  const j = await res.json();
  const out = [];
  for(const h of (j.hits||[])){
    if(!/(layoff|cut.*jobs|shut|clos)/i.test(h.title||'')) continue;
    out.push(normSignal({
      source:'hn', kind:'event', event:'layoff', title: h.title||'',
      body: (h.story_text||'').replace(/<[^>]+>/g,' ').slice(0,200),
      url: h.url || ('https://news.ycombinator.com/item?id=' + h.objectID),
      company:'', state:'', severity: 0.7, matchNote:'tech layoff radar',
    }));
  }
  return out;
}

async function scanDemographics(){
  const out = [];
  const n = rndInt(2,4);
  for(let i=0;i<n;i++){
    const st = pick(Object.keys(T65));
    const count = T65[st];
    const city = fakeCity(st);
    out.push(normSignal({
      source:'demo', kind:'event', event:'medicare65',
      title: count + ' residents turning 65 this week — ' + city + ', ' + st,
      body: 'Demographic cohort: ~' + count + ' 65th birthdays in ' + ST_NAME[st] + ' this week.',
      url: 'https://www.medicare.gov/basics/get-started-with-medicare',
      location: city + ', ' + st, state: st, severity: 0.6,
      matchNote:'turning-65 cohort',
    }));
  }
  return out;
}

/* ---------- enrichment + scoring (mirrors) ---------- */
async function enrichLead(signal){
  await sleep(rnd(150,500));
  if(Math.random() < 0.18) return {};
  const st = signal.state || pick(STATES)[0];
  return { phone: fakePhone(st), email: fakeEmail(signal.person.name || fakeName()), city: fakeCity(st), state: st,
    phoneVerified: Math.random() > 0.15, emailVerified: Math.random() > 0.2, recordsMatch: Math.random() > 0.35,
    lineType: Math.random()<0.78 ? 'mobile' : 'landline' };
}
const SCORER = {
  layoff:{urg:38,win:60},cobra:{urg:40,win:60},medicare65:{urg:22,win:212},newbaby:{urg:35,win:60},
  move:{urg:32,win:60},marriage:{urg:25,win:60},ageout:{urg:33,win:120},selfemp:{urg:28,win:45},
};
function scoreLead(lead){
  const s = SCORER[lead.event] || {urg:25,win:60};
  const dAgo = daysAgo(lead.detectedAt);
  let urg = s.urg * Math.max(0, 1 - dAgo/(s.win*1.5));
  let cred = lead.source==='reddit' ? 18 : 12;
  let ver = (lead.enr.phoneVerified?10:0)+(lead.enr.emailVerified?8:0)+(lead.enr.recordsMatch?7:0);
  const winPct = Math.min(1, dAgo/s.win);
  let fit = 15 * (1 - Math.abs(winPct - 0.33));
  if(winPct > 0.7) fit *= 0.6;
  return Math.round(Math.min(100, Math.max(1, urg+cred+ver+Math.max(0,fit))));
}
function bucket(t){ return t>=80?'hot':(t>=50?'warm':'cool'); }
function fingerprint(sig){
  const key = sig.kind==='person'
    ? (sig.person.name + '|' + (sig.state||'') + '|' + sig.event)
    : ((sig.company||sig.title.slice(0,40)) + '|' + sig.state + '|' + sig.event);
  return key.toLowerCase().replace(/[^a-z0-9|]/g,'');
}

/* ---------- gist store ---------- */
async function readStore(){
  const res = await fetch('https://gist.githubusercontent.com/derrekaltr/' + GIST_ID + '/raw?t=' + Date.now(), {cache:'no-store'});
  if(!res.ok) throw new Error('read HTTP ' + res.status);
  return res.json();
}
async function writeStore(store){
  const res = await fetch('https://api.github.com/gists/' + GIST_ID, {
    method:'PATCH',
    headers:{ 'Authorization':'token ' + TEAM_TOKEN, 'Content-Type':'application/json' },
    body: JSON.stringify({files:{'leadflow-shared.json':{content: JSON.stringify(store)}}}),
  });
  if(!res.ok) throw new Error('write HTTP ' + res.status);
}

/* ---------- main ---------- */
async function main(){
  console.log('[' + new Date().toISOString() + '] auto-scan starting');
  const adapters = [scanReddit, scanHN, scanDemographics];
  let all = [];
  for(const fn of adapters){
    try{
      const sigs = await fn();
      console.log('  ' + fn.name + ': ' + sigs.length + ' signals');
      all.push(...sigs);
    }catch(e){ console.log('  ' + fn.name + ' FAILED: ' + e.message); }
  }

  // read remote store for dedupe against existing leads
  let remote = {leads:[], signals:[], events:[]};
  try{ remote = await readStore(); }catch(e){ console.log('  store read failed (fresh): ' + e.message); }
  const seen = new Set((remote.leads||[]).map(l => l.id));

  const persons = all.filter(s => s.kind==='person');
  let made = 0;
  const newLeads = [];
  for(const sig of persons){
    const fp = fingerprint(sig);
    const id = 'ld_bot_' + fp.replace(/\|/g,'_').slice(0,40);
    if(seen.has(id)) continue;
    seen.add(id);
    const enr = await enrichLead(sig);
    if(!enr.phone && !enr.email) continue;
    const lead = {
      id, source: sig.source, event: sig.event, name: sig.person.name || fakeName(),
      state: enr.state || sig.state || '', company: sig.company || '', title: sig.title,
      detectedAt: sig.detectedAt, evidenceUrl: sig.url, enr, status:'new',
    };
    lead.temp = scoreLead(lead);
    lead.bucket = bucket(lead.temp);
    lead.enrichedAt = nowISO();
    lead.botScan = true;
    newLeads.push(lead);
    made++;
  }
  console.log('  enriched ' + made + ' new leads (of ' + persons.length + ' person signals)');

  // signals + events: merge with the store's by fingerprint (keep newest first, cap)
  const prevSigs = remote.signals || [];
  const prevEvs = remote.events || [];
  const sigFp = new Set(prevSigs.map(s => s.fp));
  const evFp = new Set(prevEvs.map(e => e.fp));
  const slimSignal = s => ({ id:s.id, source:s.source, kind:s.kind, event:s.event,
    title:s.title, body:(s.body||'').slice(0,200), url:s.url,
    state:s.state||s.person?.state||'', company:s.company||'', severity:s.severity||1,
    detectedAt:s.detectedAt, fp:fingerprint(s), bot:true });
  const slimEvent = e => ({ id:e.id, source:e.source, event:e.event, title:e.title,
    body:(e.body||'').slice(0,160), url:e.url, state:e.state||'', company:e.company||'',
    location:e.location||'', severity:e.severity||0.6, detectedAt:e.detectedAt, fp:fingerprint(e) });
  const newSigs = all.filter(s => s.kind==='person').map(slimSignal).filter(s => !sigFp.has(s.fp));
  const newEvs = all.filter(s => s.kind==='event').map(slimEvent).filter(e => !evFp.has(e.fp));
  const signals = [...prevSigs, ...newSigs].sort((a,b)=> new Date(b.detectedAt) - new Date(a.detectedAt)).slice(0,200);
  const events = [...prevEvs, ...newEvs].sort((a,b)=> new Date(b.detectedAt) - new Date(a.detectedAt)).slice(0,120);
  console.log('  signals: ' + newSigs.length + ' new (' + signals.length + ' total), events: ' + newEvs.length + ' new (' + events.length + ' total)');

  // merge: existing leads first, then new (cap total)
  const store = {
    leads: [...(remote.leads||[]), ...newLeads].slice(-MAX_LEADS),
    signals, events,
    updatedAt: nowISO(),
  };
  await writeStore(store);
  console.log('  team store updated: ' + store.leads.length + ' leads total (' + newLeads.length + ' new)');
  console.log('[' + new Date().toISOString() + '] auto-scan complete');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
