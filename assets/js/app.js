
const projectTitles={
  "shelly": {
    "ua": "AI-фото крему для рук і нігтів - Shelly Professional",
    "en": "AI Product Photos for a Hand and Nail Cream - Shelly Professional"
  },
  "amelie": {
    "ua": "AI-відеокампанія для прикрас ручної роботи - Amelie Accessories",
    "en": "AI Video Campaign for Handmade Jewelry - Amelie Accessories"
  },
  "armani": {
    "ua": "AI-реклама парфумів з одного фото продукту - Giorgio Armani Sì (концепт)",
    "en": "AI Perfume Ad Video from One Product Photo - Giorgio Armani Sì (spec)"
  },
  "blink": {
    "ua": "AI-відео з CGI-інгредієнтами для крему для повік - BlinkBetter",
    "en": "AI Video with CGI Ingredients for an Eyelid Cream - BlinkBetter"
  },
  "velour": {
    "ua": "Одне AI-фото перетворилося на fashion-відео - Velour Store",
    "en": "One AI Photo Turned into a Fashion Video - Velour Store"
  },
  "armona": {
    "ua": "Студійні AI-рендери з виробничих фото для меблевого бренду - Armona",
    "en": "AI Studio Renders from Production Photos for a Furniture Brand - Armona"
  },
  "weleda": {
    "ua": "AI-візуали для запуску продукту натуральної косметики - Weleda (концепт)",
    "en": "AI Launch Visuals for a Natural Cosmetics Product - Weleda (spec)"
  },
  "woodnest": {
    "ua": "AI-фото карнизів і настінних полиць - Woodnest Store",
    "en": "AI Product Photos for Curtain Rods and Wall Shelves - Woodnest Store"
  }
};
let DATA=window.OWLINA_DATA;
function projectPath(id){
  const slug=window.OWLINA_PATHS?.[id];
  if(typeof slug==='string')return (lang==='en'?'/en':'')+'/projects/'+slug+'.html';
}
function projectName(project){
  return projectTitles[project.id]?.[lang]||localized(project,'name');
}
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const lang=document.documentElement.lang.startsWith('en')?'en':'ua';
const FORMSPREE_ENDPOINT='https://formspree.io/f/xbdveazg';
const showAllText=lang==='en'?'Show all':'Показати всі';
function localized(row,field){const value=row?.[`${field}_${lang}`]||row?.[`${field}_ua`]||row?.[`${field}_en`]||'';return lang==='ua'?value.replaceAll('—','-'):value}
function featuredOrder(a,b){return (a.featured_order??a.sort_order??9999)-(b.featured_order??b.sort_order??9999)}
function escapeHtml(value){
  return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function photoDescription(value,asset){
  const text=String(value||'').replace(/\s+/g,' ').trim();
  if(!text)return '';
  const file=String(asset?.original_filename||'').trim().toLowerCase();
  const technical=text.toLowerCase();
  if(file&&[file,file.replace(/\.(?:jpe?g|png|webp|avif|tiff?|heic|gif)$/i,'')].some(name=>technical.endsWith(' — '+name)||(technical===name&&(/[_]/.test(name)||!/\s/.test(name)))))return '';
  if(/\.(?:jpe?g|png|webp|avif|tiff?|heic|gif)(?:$|[\s?#])/i.test(text))return '';
  if(/^(?:img|dsc|pxl|screenshot|frame)[ _-]*\d/i.test(text)||/^[\da-f_-]{12,}$/i.test(text))return '';
  if(/^(?:(?:ai[- ]?)?(?:static creatives?|visuals?|images?|фото|зображення)|original photo|client reference|storyboard|кадр|референс|оригінальне фото)(?:\s*[#№-]?\s*\d+)?[.!]?$/i.test(text))return '';
  return text;
}
function photoAlt(asset,item,related,context){
  const languages=lang==='en'?['en','ua']:['ua','en'];
  for(const locale of languages){
    for(const description of [item?.['title_'+locale],related?.['title_'+locale],item?.['caption_'+locale],related?.['caption_'+locale]]){
      const clean=photoDescription(description,asset);
      if(clean)return clean;
    }
  }
  return context;
}
function projectPhotoContext(name,section){
  const labels=lang==='en'
    ? {before:'Source image for',process:'Process image for',works:'Portfolio image from',cover:'Cover image for'}
    : {before:'Вихідне фото проєкту',process:'Проміжний кадр проєкту',works:'Кадр з проєкту',cover:'Обкладинка проєкту'};
  return labels[section]+' «'+name+'»';
}
function galleryDisplayText(item,asset,projectMedia){
  if(!projectMedia)return item;
  const rawNames=[asset.original_filename,...[asset.alt_ua,asset.alt_en]
    .filter(alt=>alt?.includes(' — ')).map(alt=>alt.split(' — ').at(-1))];
  const fileNames=new Set(rawNames.filter(Boolean).flatMap(name=>[name,name.replace(/\.[a-z0-9]{2,5}$/i,'')]));
  const result={...item};
  for(const locale of ['ua','en']){
    const title='title_'+locale,caption='caption_'+locale;
    if(!item[title]||fileNames.has(item[title])){
      result[title]=projectMedia[title]||item[title];
      result[caption]=item[caption]||projectMedia[caption];
    }
  }
  return result;
}
async function loadSupabasePortfolio(){
  const config=window.OWLINA_SUPABASE;
  if(!window.supabase?.createClient||!config?.url||!config?.publishableKey)return null;
  const client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const [projectsResult,assetsResult,mediaResult,galleryResult]=await Promise.all([
    client.from('projects').select('*').eq('published',true).order('sort_order'),
    client.from('media_assets').select('*').eq('archived',false).eq('public_visible',true),
    client.from('project_media').select('*').eq('published',true).order('sort_order'),
    client.from('gallery_items').select('*').eq('published',true).order('sort_order')
  ]);
  const failed=[projectsResult,assetsResult,mediaResult,galleryResult].find(result=>result.error);
  if(failed)throw failed.error;
  return buildPortfolio(projectsResult,assetsResult,mediaResult,galleryResult);
}
function buildPortfolio(projectsResult,assetsResult,mediaResult,galleryResult){
  const assets=new Map((assetsResult.data||[]).map(asset=>[
    asset.id,
    {...asset,source_url:asset.source_url.replace(/^assets\//,'/assets/')}
  ]));
  const media=(mediaResult.data||[]).filter(item=>assets.has(item.asset_id));
  const gallery=(galleryResult.data||[]).filter(item=>assets.has(item.asset_id));
  const imageItem=(item,project,related)=>{
    const asset=assets.get(item.asset_id);
    const caption=localized(item,'caption')||localized(item,'title')||localized(asset,'alt')||'AI static creative';
    const tags=item.categories||[];
    const category=DATA.staticCategories.find(option=>tags.includes(option.id)&&option.id!=='product')
      ||DATA.staticCategories.find(option=>tags.includes(option.id));
    const context=project?projectPhotoContext(projectName(project),(related||item).section||'works')
      :(lang==='en'?'Portfolio image':'Фото з портфоліо')+(category?': '+category[lang]:' OwLina AI Studio');
    const detail=photoAlt(asset,item,related,context);
    const subject=project?projectName(project):category?.[lang];
    const displayAlt=subject&&!detail.includes(subject)?detail+' · '+subject:detail;
    return {src:asset.source_url,displayAlt,caption,cats:item.categories||[]};
  };
  const videoItem=(item)=>{
    const asset=assets.get(item.asset_id);
    return {src:asset.source_url,poster:asset.poster_url,width:asset.width,height:asset.height,title:localized(item,'title')||localized(asset,'alt')||'AI Video',categories:item.categories?.length?item.categories:[item.category||'creative'],featured:!!item.featured};
  };
  const remoteProjects=(projectsResult.data||[]).map(project=>{
    const parts=media.filter(item=>item.project_id===project.id);
    const cover=assets.get(project.cover_asset_id);
    const images=(section)=>parts.filter(item=>item.section===section&&assets.get(item.asset_id)?.media_type==='image').map(item=>imageItem(item,project));
    const projectVideos=parts.filter(item=>item.section==='video'&&assets.get(item.asset_id)?.media_type==='video').map(videoItem);
    const works=images('works');
    return {
      id:project.id,
      name:projectName(project),
      desc:{ua:(project.description_ua||'').replaceAll('—','-'),en:project.description_en||project.description_ua||''},
      card:cover?.source_url||works[0]?.src||'',
      cardAlt:cover?photoAlt(cover,parts.find(item=>item.asset_id===cover.id),null,projectPhotoContext(projectName(project),'cover')):works[0]?.displayAlt,
      tools:(project.tools||[]).map(tool=>String(tool).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')),
      niches:project.niches||[],
      featured:!!project.featured,
      before:images('before'),
      process:images('process'),
      works,
      videos:projectVideos
    };
  });
  const publishedProjects=new Map((projectsResult.data||[]).map(project=>[project.id,project]));
  const validCategories=new Set(DATA.staticCategories.map(category=>category.id));
  const nichesByAsset=new Map();
  const sourceAssets=new Set();
  const productionAssets=new Set();
  const productionMediaByAsset=new Map();
  for(const link of media){
    const project=publishedProjects.get(link.project_id);
    if(!project)continue;
    if(link.section==='before'||link.section==='process'){
      sourceAssets.add(link.asset_id);
      continue;
    }
    if(link.section!=='works'&&link.section!=='video')continue;
    productionAssets.add(link.asset_id);
    const key=link.asset_id+':'+(link.section==='video'?'video':'static');
    const selected=productionMediaByAsset.get(key);
    if(!selected||(selected.project_id===link.project_id&&selected.sort_order>link.sort_order)){
      productionMediaByAsset.set(key,link);
    }
    const niches=project.niches;
    if(!niches?.length)continue;
    const tags=nichesByAsset.get(link.asset_id)||new Set();
    niches.forEach(niche=>{if(validCategories.has(niche))tags.add(niche)});
    nichesByAsset.set(link.asset_id,tags);
  }
  const taggedGallery=gallery.filter(item=>!sourceAssets.has(item.asset_id)||productionAssets.has(item.asset_id)).map(item=>({
    ...galleryDisplayText(item,assets.get(item.asset_id),productionMediaByAsset.get(item.asset_id+':'+item.gallery_type)),
    categories:[...new Set([
    ...(item.categories||[]),...(nichesByAsset.get(item.asset_id)||[])
  ])]}));
  const staticRows=taggedGallery.filter(item=>item.gallery_type==='static');
  const videoRows=taggedGallery.filter(item=>item.gallery_type==='video');
  return {
    ...DATA,
    projects:remoteProjects,
    staticLibrary:staticRows.map(item=>{
      const linked=productionMediaByAsset.get(item.asset_id+':static');
      return imageItem(item,publishedProjects.get(linked?.project_id),linked);
    }),
    staticFeatured:staticRows.filter(item=>item.featured).sort(featuredOrder).map(item=>assets.get(item.asset_id).source_url),
    videos:videoRows.map(videoItem)
  };
}
function short(t){return t.length>135?t.slice(0,132)+'...':t}
function catFor(item, fallback='ads'){
  const s=(item.src||'').toLowerCase();
  if(s.includes('armona')||s.includes('furniture')||s.includes('woodnest')||s.includes('karnyz')||s.includes('polytsya')||s.includes('shelf')||s.includes('curtain'))return 'furniture';
  if(s.includes('amelie')||s.includes('bizhuter')||s.includes('57fb')||s.includes('7ba2'))return 'jewelry';
  if(s.includes('shelly')||s.includes('weleda')||s.includes('sisters')||s.includes('smile')||s.includes('globe'))return 'beauty';
  if(s.includes('lingerie')||s.includes('linger')||s.includes('ling_')||s.includes('rain_concept')||s.includes('armani')||s.includes('velour'))return 'fashion';
  if(s.includes('harlem'))return 'food';
  if(s.includes('dikiy'))return 'barber';
  if(s.includes('bouqets'))return 'seasonal';
  return fallback;
}
function captionForItem(item){
  const match=DATA.staticLibrary?.find(x=>x.src===item.src);
  return item.caption||match?.caption||'AI static creative';
}
function mediaFigure(item,extra=''){
  const cats=item.cats||[item.cat||catFor(item)];
  const caption=captionForItem(item);
  const preview=cloudinaryImage(item.src,760);
  const alt=escapeHtml(item.displayAlt||photoDescription(item.title)||photoDescription(caption)||(lang==='en'?'Portfolio image':'Фото з портфоліо'));
  return `<figure class="shot ${extra}" data-cats="${escapeHtml(cats.join(','))}" data-src="${escapeHtml(item.src)}" data-alt="${alt}"><img loading="lazy" decoding="async" src="${escapeHtml(preview)}" alt="${alt}"><figcaption>${escapeHtml(caption)}</figcaption></figure>`
}
function cloudinaryImage(src,w=900){
  if(!src||!src.includes('res.cloudinary.com')||!src.includes('/image/upload/'))return src;
  return src.replace('/image/upload/',`/image/upload/f_auto,q_auto,c_limit,w_${w}/`);
}
function lightboxImage(src){
  return src.replace(/^(https:\/\/res\.cloudinary\.com\/[^/?#]+\/image\/upload\/)(?!f_auto,q_auto\/)/i,'$1f_auto,q_auto/');
}
function cloudinaryVideo(src,w=720){
  if(!src||!src.includes('res.cloudinary.com')||!src.includes('/video/upload/'))return src;
  return src.replace('/video/upload/',`/video/upload/q_auto,c_limit,w_${w}/`);
}
function projectPage(){
  const prefix=/\/en\/(?:index\.html)?$/.test(location.pathname)?'../':'';
  return prefix+(lang==='en'?'projects-en.html':'projects.html');
}
function card(p,catalog=false){
  const href=projectPath(p.id)||(catalog?'':projectPage())+'#'+encodeURIComponent(p.id);
  const images=[...(p.works||[]),...(p.before||[]),...(p.process||[])];
  const coverItem=images.find(item=>item.src===p.card);
  const alt=p.cardAlt||coverItem?.displayAlt||photoDescription(coverItem?.title)||photoDescription(coverItem?.caption)||projectPhotoContext(p.name,'cover');
  const cover=p.card?`<figure><img loading="lazy" decoding="async" src="${escapeHtml(cloudinaryImage(p.card,640))}" alt="${escapeHtml(alt)}"></figure>`:'';
  return `<a class="project-card" href="${href}">${cover}<div class="project-card-body"><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(short(p.desc[lang]))}</p>${catalog?'':`<div class="pill-row">${p.tools.slice(0,3).map(x=>`<span class="pill">${x}</span>`).join('')}</div>`}</div></a>`
}
function posterFor(src){
  if(!src||!src.includes('res.cloudinary.com')||!src.includes('/video/upload/'))return '';
  return src.replace('/video/upload/','/video/upload/so_1,f_jpg,q_auto,c_limit,w_640/').replace(/\.(mp4|mov|webm)(\?.*)?$/i,'.jpg');
}
function scrollToProject(target){
  const header=document.querySelector('.site-header');
  const offset=(header?.offsetHeight||0)+14;
  const top=target.getBoundingClientRect().top+window.scrollY-offset;
  window.scrollTo({top:Math.max(0,top),behavior:'auto'});
}
const packedLayouts=new WeakMap();
function packGrid(grid){
  if(!grid||!window.ResizeObserver)return;
  packedLayouts.get(grid)?.disconnect();
  const cards=Array.from(grid.children).filter(card=>card.matches('.shot,.project-card,.video-card'));
  grid.classList.toggle('packed-grid',cards.length>0);
  if(!cards.length)return;
  let frame=0;
  function layout(){
    if(!grid.clientWidth)return;
    const styles=getComputedStyle(grid);
    const columns=Number(styles.getPropertyValue('--packed-columns'));
    const gap=parseFloat(styles.getPropertyValue('--packed-gap'));
    const rowSize=parseFloat(styles.getPropertyValue('--packed-row'));
    if(!columns||!rowSize)return;
    const bottoms=Array(columns).fill(0);
    const sizes=cards.map(card=>card.offsetHeight);
    cards.forEach((card,index)=>{
      if(!sizes[index])return;
      const column=bottoms.indexOf(Math.min(...bottoms));
      const span=Math.ceil(sizes[index]/rowSize);
      card.style.setProperty('--packed-column',column+1);
      card.style.setProperty('--packed-start',bottoms[column]+1);
      card.style.setProperty('--packed-span',span);
      bottoms[column]+=span+Math.ceil(gap/rowSize);
    });
  }
  const observer=new ResizeObserver(()=>{
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;layout()});
  });
  packedLayouts.set(grid,{disconnect(){observer.disconnect();cancelAnimationFrame(frame)}});
  layout();
  observer.observe(grid);
  cards.forEach(card=>observer.observe(card));
}
function releasePackedGrid(grid){
  packedLayouts.get(grid)?.disconnect();
  packedLayouts.delete(grid);
}
function allStatic(){
  if(DATA.staticLibrary)return DATA.staticLibrary;
  const all=[];
  DATA.projects.forEach(p=>(p.works||[]).forEach(x=>all.push({...x,cats:[catFor(x)]})));
  DATA.extraSeries.forEach(g=>g.items.forEach(u=>all.push({src:u,alt:g.title[lang]+' AI visual',cats:[catFor({src:u})]})));
  return all;
}
function featuredStatic(){
  const all=allStatic();
  return (DATA.staticFeatured||[]).map(src=>all.find(x=>x.src===src)||{src,cats:[],alt:'AI static creative by OwLina AI Studio'}).filter(Boolean);
}
const staticPageSize=24;
let staticNiche='all',staticLimit=staticPageSize;
function renderStatic(){
  const wrap=$('#static-gallery'); if(!wrap)return;
  const isStaticPage=location.pathname.includes('static');
  const matches=isStaticPage?allStatic().filter(item=>staticNiche==='all'||(item.cats||[]).includes(staticNiche)):featuredStatic();
  const all=isStaticPage?matches.slice(0,staticLimit):matches;
  wrap.innerHTML=all.map(x=>mediaFigure(x)).join('');
  if(!isStaticPage)wrap.classList.add('static-preview','collapsed');
  else wrap.classList.remove('static-preview','collapsed');
  const filters=$('#static-filters');
  if(filters)filters.innerHTML=isStaticPage?DATA.staticCategories.map(c=>`<button class="filter-btn ${c.id===staticNiche?'active':''}" data-cat="${c.id}" aria-pressed="${c.id===staticNiche}">${c[lang]}</button>`).join(''):'';
  const more=$('[data-more-static]');
  if(more)more.parentElement.hidden=staticLimit>=matches.length;
  packGrid(wrap);
}
function applyStaticFilter(cat){
  staticNiche=cat;
  staticLimit=staticPageSize;
  renderStatic();
  $(`#static-filters [data-cat="${cat}"]`)?.focus({preventScroll:true});
}
let homeProjectNiche='all';
function renderProjectCards(catalog){
  const grid=$(catalog?'#project-catalog-grid':'#featured-projects');
  if(!grid)return;
  const filters=$(catalog?'#catalog-project-filters':'#home-project-filters');
  const requested=catalog?new URLSearchParams(location.search).get('niche'):homeProjectNiche;
  const niche=DATA.staticCategories.some(category=>category.id===requested)?requested:'all';
  const filterMarkup=DATA.staticCategories.map(category=>`<button type="button" class="filter-btn ${category.id===niche?'active':''}" data-project-niche="${category.id}" aria-pressed="${category.id===niche}">${category[lang]}</button>`).join('');
  const focused=document.activeElement?.dataset.projectNiche;
  if(filters.innerHTML!==filterMarkup){
    filters.innerHTML=filterMarkup;
    if(focused)Array.from(filters.children).find(button=>button.dataset.projectNiche===focused)?.focus({preventScroll:true});
  }
  const matches=DATA.projects.filter(p=>niche==='all'?(catalog||p.featured):(p.niches||[]).includes(niche));
  grid.innerHTML=matches.map(p=>card(p,catalog)).join('')||`<p class="project-empty">${lang==='en'?'No projects in this niche yet.':'У цій ніші поки немає проєктів.'}</p>`;
  packGrid(grid);
  const showAll=$('#show-all-projects');
  if(!catalog&&showAll)showAll.href=projectPage()+(niche==='all'?'':'?niche='+encodeURIComponent(niche));
}
function renderHome(){
  renderProjectCards(false);
  renderStatic();
  const featuredNames=['Amelie Accessories video campaign','Armani Sì campaign edit','BlinkBetter CGI ingredients','Fashion Full Look Motion Editorial','AI Cartoon Mascot for Shelley','AI Influencer Kiara Lifestyle Video','HeyGen AI Avatar: Saving Our Oceans','AI Fashion Editorial Motion'];
  const selectedVideos=DATA.videos.filter(v=>v.featured).slice(0,8);
  const featuredVideos=selectedVideos.length?selectedVideos:featuredNames.map(name=>DATA.videos.find(v=>v.title===name)).filter(Boolean);
  const mv=$('#motion-grid'); if(mv){mv.innerHTML=featuredVideos.map(videoCard).join('');packGrid(mv)}
}
function caseMarkup(p){
  const before=[...(p.before||[]),...(p.process||[])];
  const description=escapeHtml(p.desc[lang]).replace(/https:\/\/www\.magcloud\.com\/browse\/issue\/\d+/g,
    url=>'<a href="'+url+'" target="_blank" rel="noopener">MagCloud ↗</a>');
  return `<article class="case" id="${escapeHtml(p.id)}"><h1>${escapeHtml(p.name)}</h1><div class="case-layout"><div class="case-top"><aside class="case-aside"><p class="case-copy">${description}</p><div class="pill-row">${p.tools.map(x=>`<span class="pill">${x}</span>`).join('')}</div></aside>${before.length?`<div class="case-before"><h3>${lang==='en'?'Before / process':'До / процес'}</h3><div class="mini-gallery">${before.map(x=>mediaFigure(x)).join('')}</div></div>`:''}</div><div><h3>AI Production</h3><div class="masonry">${(p.works||[]).map(x=>mediaFigure(x)).join('')}</div>${p.videos&&p.videos.length?`<h3>${lang==='en'?'Video':'Відео'}</h3><div class="video-grid">${p.videos.map(videoCard).join('')}</div>`:''}</div></div></article>`
}
function renderProjects(navigate=false){
  const catalog=$('#project-catalog');
  const detail=$('#project-detail');
  if(!catalog||!detail)return;
  const hash=location.hash.slice(1);
  const path=projectPath(hash);
  if(path){location.replace(path);return}
  const p=DATA.projects.find(project=>encodeURIComponent(project.id)===hash);
  catalog.hidden=Boolean(p);
  detail.hidden=!p;
  $$('.packed-grid',detail).forEach(releasePackedGrid);
  if(!p){
    $('#case-list').replaceChildren();
    renderProjectCards(true);
    if(navigate)requestAnimationFrame(()=>{const title=$('#project-catalog-title');title.focus({preventScroll:true});scrollToProject(title)});
    return;
  }
  const list=$('#case-list');
  const opening=list.firstElementChild?.id!==p.id;
  list.innerHTML=caseMarkup(p)
  if(opening||navigate)requestAnimationFrame(()=>{const back=$('.project-back');if(navigate)back.focus({preventScroll:true});scrollToProject(back)});
  $$('.mini-gallery,.masonry,.video-grid',detail).forEach(packGrid);
}
function renderVideosPage(){
  const full=$('#all-video-grid'); if(!full)return;
  const filters=$('#video-filters');
  if(filters)filters.innerHTML=DATA.videoCategories.map((c,i)=>`<button class="video-filter filter-btn ${i===0?'active':''}" data-video-cat="${c.id}">${c[lang]}</button>`).join('');
  full.innerHTML=DATA.videos.map(videoCard).join('');
  packGrid(full);
}
function videoCard(v){
  const poster=(v.poster?cloudinaryImage(v.poster,720):posterFor(v.src))||'';
  const webVideo=cloudinaryVideo(v.src,720);
  const categories=(v.categories||[v.category||'creative']).filter(cat=>DATA.videoCategories.some(option=>option.id===cat)).join(',');
  const posterAttr=escapeHtml(poster);
  const title=escapeHtml(v.title);
  const width=Number(v.width),height=Number(v.height);
  const ratio=width>0&&height>0&&Number.isFinite(width/height)?` style="--video-ratio:${width}/${height}"`:'';
  return `<article class="video-card" data-category="${categories}" data-video-src="${escapeHtml(webVideo)}">
    <div class="video-preview"><video src="${escapeHtml(webVideo)}" aria-label="${title}" ${posterAttr?`poster="${posterAttr}"`:''}${ratio} controls muted playsinline preload="none"></video>
    ${posterAttr?`<img loading="lazy" decoding="async" src="${posterAttr}" alt="${title}"><span class="video-preview-play" aria-hidden="true"></span>`:''}</div><h3>${title}</h3></article>`
}
function renderPortfolio(){renderHome();renderProjects();renderVideosPage()}
if(typeof module!=='undefined' && module.exports){
  module.exports={buildPortfolio,card,caseMarkup,mediaFigure};
}else{
document.addEventListener('error',e=>{if(e.target.matches?.('.video-preview img'))e.target.hidden=true},true);
const standalone=$('#project-detail')&&!$('#project-catalog');
if(standalone){
  $$('.mini-gallery,.masonry,.video-grid').forEach(packGrid);
}else{
  renderStatic();
  renderVideosPage();
  if(location.hash&&projectPath(location.hash.slice(1)))renderProjects();
  window.addEventListener('hashchange',()=>renderProjects(true));
  loadSupabasePortfolio().then(remote=>{
    if(!remote)return;
    DATA=remote;
    const counter=$('#project-count');
    if(counter)counter.textContent=DATA.projects.length;
    renderPortfolio();
  }).catch(error=>console.warn('OwLina portfolio fallback is active:',error.message));
}
document.addEventListener('click',e=>{
  const projectFilter=e.target.closest('[data-project-niche]');
  if(projectFilter){
    const niche=projectFilter.dataset.projectNiche;
    const catalog=Boolean(projectFilter.closest('#project-catalog'));
    if(catalog){
      const url=new URL(location.href);
      if(niche==='all')url.searchParams.delete('niche');else url.searchParams.set('niche',niche);
      history.replaceState(null,'',url);
    }else homeProjectNiche=niche;
    renderProjectCards(catalog);
    return;
  }
  const videoFilter=e.target.closest('.video-filter'); if(videoFilter){$$('.video-filter').forEach(x=>x.classList.remove('active'));videoFilter.classList.add('active');const cat=videoFilter.dataset.videoCat;$$('#all-video-grid .video-card').forEach(card=>{card.style.display=(cat==='all'||card.dataset.category.split(',').includes(cat))?'':'none'});}
  const filter=e.target.closest('#static-filters [data-cat]'); if(filter)applyStaticFilter(filter.dataset.cat);
  if(e.target.closest('[data-more-static]')){
    const previous=staticLimit;
    staticLimit+=staticPageSize;
    renderStatic();
    const next=$$('#static-gallery .shot')[previous];
    if(next){next.tabIndex=-1;next.focus({preventScroll:true})}
  }
  const serviceTab=e.target.closest('.stab'); if(serviceTab){$$('.stab').forEach(x=>x.classList.remove('active'));$$('.spanel').forEach(x=>x.classList.remove('active'));serviceTab.classList.add('active');$('#p-'+serviceTab.dataset.p)?.classList.add('active');}
  const show=e.target.closest('[data-show-static]'); if(show){location.href=lang==='en'?'static-en.html':'static.html';}
  const faq=e.target.closest('.faq-q'); if(faq)faq.closest('.faq-item').classList.toggle('open');
  const openBrief=e.target.closest('[data-open-brief]'); if(openBrief){e.preventDefault();const modal=$('.brief-modal');modal?.querySelector('.brief-dialog')?.classList.remove('sent');modal?.classList.add('open');}
  const closeBrief=e.target.closest('[data-close-brief]'); if(closeBrief||e.target.matches('.brief-modal'))$('.brief-modal')?.classList.remove('open');
});
const briefForm=$('.brief-form');
if(briefForm){
  const contactField=$('#brief-contact');
  const validateContact=()=>{
    if(!contactField)return true;
    const v=contactField.value.trim();
    const digits=v.replace(/\D/g,'');
    const isTelegram=/^@[A-Za-z0-9_]{3,32}$/.test(v);
    const isPhone=digits.length>=10;
    const msg=lang==='en'?'Enter Telegram as @username or a phone number with at least 10 digits.':'Вкажіть Telegram у форматі @username або телефон мінімум з 10 цифрами.';
    contactField.setCustomValidity(isTelegram||isPhone?'':msg);
    return contactField.checkValidity();
  };
  contactField?.addEventListener('input',validateContact);
  briefForm.addEventListener('submit',async e=>{
    e.preventDefault();
    const status=$('.brief-status');
    status.classList.remove('error');
    status.textContent='';
    if(!validateContact()){
      status.textContent=lang==='en'?'Enter Telegram as @username or a phone number with at least 10 digits.':'Вкажіть Telegram у форматі @username або телефон мінімум з 10 цифрами.';
      status.classList.add('error');
      contactField.reportValidity();
      contactField.focus();
      return;
    }
    if(FORMSPREE_ENDPOINT.includes('REPLACE_WITH_YOUR_ID')){
      status.textContent=lang==='en'?'Formspree is not connected yet. Add your Formspree form ID first.':'Formspree ще не підключено. Спочатку додайте ID форми Formspree.';
      status.classList.add('error');
      return;
    }
    const submit=briefForm.querySelector('button[type="submit"]');
    submit.disabled=true;
    status.textContent=lang==='en'?'Sending...':'Надсилаю...';
    try{
      const res=await fetch(FORMSPREE_ENDPOINT,{method:'POST',headers:{Accept:'application/json'},body:new FormData(briefForm)});
      if(!res.ok)throw new Error('send failed');
      briefForm.reset();
      status.textContent='';
      const dialog=briefForm.closest('.brief-dialog');
      const success=dialog?.querySelector('.brief-success');
      if(success)success.textContent=briefForm.dataset.success;
      dialog?.classList.add('sent');
    }catch(err){
      status.textContent=lang==='en'?'Something went wrong. Please try again or contact me on Telegram.':'Щось пішло не так. Спробуйте ще раз або напишіть мені в Telegram.';
      status.classList.add('error');
    }finally{
      submit.disabled=false;
    }
  });
}
let lbItems=[],lbIndex=0,scale=1,tx=0,ty=0,drag=false,sx=0,sy=0,dragPointer=null;
function isVisible(el){return getComputedStyle(el).display!=='none'&&!!(el.offsetWidth||el.offsetHeight||el.getClientRects().length)}
function collect(scope=document){lbItems=$$('.shot',scope).filter(isVisible).map(el=>({src:el.dataset.src,alt:el.dataset.alt}))}
function apply(){const im=$('#lb-img'),vp=$('.lightbox-viewport');if(im)im.style.transform=`translate(${tx}px,${ty}px) scale(${scale})`;vp?.classList.toggle('can-pan',scale>1);if(scale===1)vp?.classList.remove('is-panning')}
function resetLbView(){scale=1;tx=0;ty=0;drag=false;dragPointer=null;apply()}
function showLbItem(){resetLbView();const im=$('#lb-img');if(!im||!lbItems.length)return;im.draggable=false;im.src=lightboxImage(lbItems[lbIndex].src);im.alt=lbItems[lbIndex].alt;$('.lightbox').classList.add('open');apply()}
function openLbFromShot(sh){const scope=sh.closest('.mini-gallery,.masonry,#static-gallery')||document;collect(scope);lbIndex=Math.max(0,lbItems.findIndex(x=>x.src===sh.dataset.src));showLbItem()}
function closeLightbox(){const lb=$('.lightbox');const im=$('#lb-img');resetLbView();if(im){im.removeAttribute('src');im.alt=''}lb?.classList.remove('open')}
function stopLb(e){e.preventDefault();e.stopPropagation();if(e.stopImmediatePropagation)e.stopImmediatePropagation()}
function bindLbButton(selector,handler){const btn=$(selector);if(!btn)return;['click','pointerup','touchend'].forEach(type=>btn.addEventListener(type,e=>{stopLb(e);handler(e)},{passive:false}))}
bindLbButton('.lb-close',closeLightbox);
bindLbButton('.lb-prev',()=>{if(!lbItems.length)return;lbIndex=(lbIndex-1+lbItems.length)%lbItems.length;showLbItem()});
bindLbButton('.lb-next',()=>{if(!lbItems.length)return;lbIndex=(lbIndex+1)%lbItems.length;showLbItem()});
document.addEventListener('click',e=>{const sh=e.target.closest('.shot');if(sh){e.preventDefault();openLbFromShot(sh)}else if(e.target.matches('.lightbox'))closeLightbox()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeLightbox();$('.brief-modal')?.classList.remove('open')}});
const vp=$('.lightbox-viewport');if(vp){
  const im=$('#lb-img');
  im?.addEventListener('dragstart',e=>e.preventDefault());
  vp.addEventListener('wheel',e=>{
    e.preventDefault();
    const oldScale=scale;
    const nextScale=Math.min(6,Math.max(1,scale+(e.deltaY<0?.25:-.25)));
    if(nextScale===oldScale)return;
    const rect=vp.getBoundingClientRect();
    const px=e.clientX-(rect.left+rect.width/2),py=e.clientY-(rect.top+rect.height/2);
    tx=px-(px-tx)*(nextScale/oldScale);
    ty=py-(py-ty)*(nextScale/oldScale);
    scale=nextScale;
    if(scale===1){tx=0;ty=0}
    apply();
  },{passive:false});
  vp.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')||scale===1||(e.pointerType==='mouse'&&e.button!==0))return;
    e.preventDefault();drag=true;dragPointer=e.pointerId;sx=e.clientX-tx;sy=e.clientY-ty;
    vp.classList.add('is-panning');vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener('pointermove',e=>{if(!drag||dragPointer!==e.pointerId||scale===1)return;e.preventDefault();tx=e.clientX-sx;ty=e.clientY-sy;apply()});
  const endPan=e=>{if(dragPointer!==null&&e.pointerId!==dragPointer)return;drag=false;dragPointer=null;vp.classList.remove('is-panning');if(vp.hasPointerCapture?.(e.pointerId))vp.releasePointerCapture(e.pointerId)};
  vp.addEventListener('pointerup',endPan);vp.addEventListener('pointercancel',endPan);
  vp.addEventListener('dblclick',e=>{if(e.target.closest('button'))return;e.preventDefault();resetLbView()});
}
document.addEventListener('mouseover',e=>{const card=e.target.closest('.video-card');if(!card)return;const v=card.querySelector('video');if(v){v.muted=true;v.play().catch(()=>{})}});
document.addEventListener('mouseout',e=>{const card=e.target.closest('.video-card');if(!card||card.contains(e.relatedTarget))return;const v=card.querySelector('video');if(v){v.pause();v.currentTime=0}});
document.addEventListener('click',e=>{const card=e.target.closest('.video-card');if(!card)return;const src=card.dataset.videoSrc||card.querySelector('video')?.currentSrc||card.querySelector('video')?.src;if(!src)return;const modal=$('.video-modal');const player=$('#video-modal-player');if(modal&&player){player.setAttribute('aria-label',card.querySelector('h3').textContent);player.src=src;player.play().catch(()=>{});modal.classList.add('open')}});
document.addEventListener('click',e=>{if(e.target.matches('.video-modal-close')||e.target.matches('.video-modal')){const modal=$('.video-modal');const player=$('#video-modal-player');if(player){player.pause();player.removeAttribute('src');player.load()}modal?.classList.remove('open')}});
const aboutGrid=$('.about-grid');
if(aboutGrid&&'IntersectionObserver' in window){
  const io=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('reveal-in');io.unobserve(entry.target)}}),{threshold:.22});
  io.observe(aboutGrid);
}else if(aboutGrid){aboutGrid.classList.add('reveal-in')}
const heroMedia=$('.hero-media');
if(heroMedia&&matchMedia('(pointer:fine)').matches){
  document.addEventListener('mousemove',e=>{
    const x=(e.clientX/window.innerWidth-.5)*10;
    const y=(e.clientY/window.innerHeight-.5)*8;
    heroMedia.style.transform=`translate3d(${x}px,${y}px,0)`;
  });
}
const heroVideo=$('.hero-showreel video');
const heroPlay=$('.hero-play');
if(heroVideo){
  heroVideo.muted=true;
  heroVideo.loop=true;
  heroVideo.playsInline=true;
  heroVideo.autoplay=true;
  heroVideo.preload='auto';
  const startHeroVideo=()=>{
    heroVideo.muted=true;
    const promise=heroVideo.play();
    if(promise&&typeof promise.catch==='function')promise.catch(()=>{});
  };
  const syncHeroPlay=()=>{if(heroPlay)heroPlay.classList.toggle('visible',heroVideo.paused)};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startHeroVideo,{once:true});
  else startHeroVideo();
  heroVideo.addEventListener('canplay',startHeroVideo,{once:true});
  heroVideo.addEventListener('play',syncHeroPlay);
  heroVideo.addEventListener('pause',syncHeroPlay);
  heroVideo.addEventListener('ended',()=>{heroVideo.currentTime=0;startHeroVideo()});
  heroPlay?.addEventListener('click',e=>{e.preventDefault();startHeroVideo();setTimeout(syncHeroPlay,120)});
  ['pointerdown','touchstart','mousemove','scroll'].forEach(evt=>window.addEventListener(evt,startHeroVideo,{once:true,passive:true}));
  setTimeout(syncHeroPlay,900);
}
if(matchMedia('(pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const glow=document.createElement('div');
  glow.className='cursor-glow';
  document.body.appendChild(glow);
  let gx=window.innerWidth/2,gy=window.innerHeight/2,txg=gx,tyg=gy,raf=null;
  function moveGlow(){
    gx+=(txg-gx)*0.16;
    gy+=(tyg-gy)*0.16;
    glow.style.transform=`translate3d(${gx}px,${gy}px,0) translate(-50%,-50%)`;
    raf=requestAnimationFrame(moveGlow);
  }
  document.addEventListener('mousemove',e=>{
    txg=e.clientX;tyg=e.clientY;
    glow.style.opacity='1';
    if(!raf)moveGlow();
  });
  document.addEventListener('mouseleave',()=>{glow.style.opacity='0'});
  document.addEventListener('mouseenter',()=>{glow.style.opacity='1'});
}

}
