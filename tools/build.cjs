// Run from repository root with Node 22+ and cheerio installed in tools.
const fs = require('node:fs')
const {load} = require('cheerio')
const site = 'https://owlinaai.com'
const read = file => fs.readFileSync(file,'utf8').replaceAll('\r','')
const pending = new Map()
const date = new Date().toISOString().slice(0,10)
const previous = load(read('sitemap.xml'),{xml:true})
const sitemap = []
const links = []
const paths = {}
global.window = {OWLINA_PATHS:paths}
require('../assets/js/data.js')
require('../assets/js/supabase-config.js')

async function query(table){
  const {url,publishableKey} = window.OWLINA_SUPABASE
  const filter = table==='media_assets' ? 'archived=eq.false&public_visible=eq.true' : 'published=eq.true&order=sort_order'
  const result = await fetch(url+'/rest/v1/'+table+'?'+filter,{headers:{apikey:publishableKey}})
  if(!result.ok) throw Error(table+' '+result.status)
  const data = await result.json()
  if(!data.length || data.length>=1000) throw Error('Check row count for '+table)
  return {data}
}

function schema($,object){
  $('script[type="application/ld+json"]').remove()
  $('head').append('<script type="application/ld+json">'+JSON.stringify(object).replaceAll('<','\\u003c')+'</script>')
}

function homeSchema($,en){
  const graph = JSON.parse($('script[type="application/ld+json"]').first().text())['@graph'].slice(0,3)
  const offers = []
  function offer(service,name,amount,minimum=false){
    const item = {'@type':'Offer',name,itemOffered:{'@type':'Service',name:service}}
    if(amount){
      const price = amount.match(/\d+/)[0]
      if(minimum) item.priceSpecification = {'@type':'PriceSpecification',minPrice:price,priceCurrency:'USD'}
      else Object.assign(item,{price,priceCurrency:'USD'})
    }
    offers.push(item)
  }
  $('.spanel .ptr').each((_,row)=>{
    const key = $(row).closest('.spanel').attr('id').slice(2)
    const service = $('[data-p="'+key+'"]').text()
    const label = $(row).find('.ptl,.pts').map((_,node)=>$(node).text()).get().join(' ')
    offer(service,service+' · '+label,$(row).find('.ptp').text())
  })
  $('.vtr').slice(1).each((_,row)=>{
    $(row).find('.p').each((i,cell)=>{
      const label = $('.vtr .h').eq(i+1).text()+' · '+$(row).find('.d').text()
      offer(en?'AI Video':'AI-відео',label,$(cell).text(),true)
    })
  })
  offer(en?'AI influencer':'AI-інфлюенсер',$('#influencer').text())
  graph[0].hasOfferCatalog.itemListElement = offers
  const mainEntity = $('.faq-item').map((_,item)=>({
    '@type':'Question',name:$(item).find('.faq-q span').first().text(),
    acceptedAnswer:{'@type':'Answer',text:$(item).find('.faq-a').text()}
  })).get()
  graph.push({'@type':'FAQPage',mainEntity})
  schema($,{'@context':'https://schema.org','@graph':graph})
}

function save($,uk,en,english){
  const path = english?en:uk
  const file = path.slice(1)+(path.endsWith('/')?'index.html':'')
  const lang = english?'en':'uk'
  $('html').attr('lang',lang)
  $('link[rel=canonical]').attr('href',site+path)
  $('meta[property="og:url"]').attr('content',site+path)
  $('.langs a').first().attr('href',uk)
  $('.langs a').last().attr('href',en)
  const alternates = Object.entries({uk,en,'x-default':en}).map(([key,value])=>{
    $('link[hreflang="'+key+'"]').attr('href',site+value)
    return '<xhtml:link rel="alternate" hreflang="'+key+'" href="'+site+value+'"/>'
  })
  const app = $('script[src*="js/app.js"]')
  if(!app.length || $('link[hreflang]').length!==3) throw Error(file)
  app.attr('src','/assets/js/app.js?v=20261212')
  $('script[src*="project-paths.js"]').remove()
  app.before('<script src="/assets/js/project-paths.js"></script>')
  let html = $.html()
  if(!english) html = html.replaceAll('—','-')
  const old = previous('url').filter((_,node)=>previous(node).find('loc').text()===site+path)
  const unchanged = fs.existsSync(file)&&read(file)===html
  const modified = unchanged&&old.find('lastmod').text()||date
  sitemap.push('<url><loc>'+site+path+'</loc><lastmod>'+modified+'</lastmod>'+alternates.join('')+'</url>')
  pending.set(file,html)
}

const brands = {shelly:'Shelly Professional',amelie:'Amelie Accessories',armani:'Giorgio Armani',blink:'BlinkBetter',
  velour:'Velour Store',armona:'Armona',weleda:'Weleda',woodnest:'Woodnest Store',
  4:'Remnova',6:"Sister’s of Aroma",8:'Unico',10:'Lemanta',
  'ai-fashion-editorial-magazine-cover-for-ala-s':'ALAÏS',
  'holiday-ai-product-visuals-for-a-cosmetics-brand-milky-dream':'Milky Dream',
  'ai-lookbook-for-a-clothing-brand-with-motion-graphics':'Asusual'}

function casePage(template,p,renderer,en){
  const $ = load(template)
  const ukPath = '/projects/'+paths[p.id]+'.html'
  const enPath = '/en'+ukPath
  const url = site+(en?enPath:ukPath)
  const description = p.desc[en?'en':'ua']
  const title = p.name+' | OwLina AI Studio'
  $('#project-catalog').remove()
  $('#project-detail').removeAttr('hidden')
  $('.project-back').attr('href',en?'/projects-en.html':'/projects.html')
  $('#case-list').html(renderer.caseMarkup(p))
  $('script[src*="supabase"]').remove()
  $('[src],[href]').each((_,node)=>{
    const key = $(node).attr('href')?'href':'src'
    const value = $(node).attr(key)
    if(value&&!/^(https?:|\/|#|mailto:)/.test(value)) $(node).attr(key,new URL(value,site).href.slice(site.length))
  })
  $('title').text(title)
  $('meta[name=description],meta[property="og:description"],meta[name="twitter:description"]').attr('content',description.slice(0,160))
  $('meta[property="og:title"],meta[name="twitter:title"]').attr('content',title)
  $('meta[property="og:image"],meta[name="twitter:image"]').attr('content',new URL(p.card,site).href)
  const image = [...new Set([p.card,...[...p.works,...p.before,...p.process].map(item=>item.src)].filter(Boolean).map(src=>new URL(src,site).href))]
  const work = {'@context':'https://schema.org','@type':'CreativeWork',name:p.name,url,inLanguage:en?'en':'uk',
    description,genre:p.id==='blink'?'CGI':p.videos.length?'AI video':p.niches.includes('fashion')?'AI fashion editorial':'AI product photography',
    keywords:[p.name,...p.niches].join(', '),creator:{'@id':site+'/#studio'},image}
  if(brands[p.id]) work.mentions = {'@type':'Brand',name:brands[p.id]}
  if(brands[p.id]==='ALAÏS') work.publication = {'@type':'PublicationEvent',name:'ALAÏS Magazine, Wild Form issue, December 2026'}
  schema($,work)
  save($,ukPath,enPath,en)
  if(en) links.push('- ['+p.name+']('+url+')')
}

async function build(){
  const rows = await Promise.all(['projects','media_assets','project_media','gallery_items'].map(query))
  for(const en of [true,false]){
    global.document = {documentElement:{lang:en?'en':'uk'}}
    delete require.cache[require.resolve('../assets/js/app.js')]
    const renderer = require('../assets/js/app.js')
    const data = renderer.buildPortfolio(...rows)
    if(en){
      for(const project of data.projects){
        const slug = project.name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
        if(!slug || Object.values(paths).includes(slug)) throw Error('Invalid slug '+slug)
        paths[project.id] = slug
      }
    }
    const home = load(read(en?'en/index.html':'index.html'))
    home('#project-count').text(data.projects.length)
    home('#featured-projects').html(data.projects.map(p=>renderer.card(p)).join(''))
    const press = data.projects.find(p=>brands[p.id]==='ALAÏS')
    if(press) home('.press-project-link').attr('href',(en?'/en':'')+'/projects/'+paths[press.id]+'.html')
    homeSchema(home,en)
    save(home,'/','/en/',en)
    for(const name of ['projects','videos','static']){
      const $ = load(read(name+(en?'-en':'')+'.html'))
      if(name==='projects'){
        for(const p of data.projects) casePage($.html(),p,renderer,en)
        $('#project-catalog-grid').html(data.projects.map(p=>renderer.card(p,true)).join(''))
      }
      if(name==='static') $('#static-gallery').html(data.staticLibrary.map(item=>renderer.mediaFigure(item)).join(''))
      save($,'/'+name+'.html','/'+name+'-en.html',en)
    }
  }
  pending.set('assets/js/project-paths.js','window.OWLINA_PATHS = '+JSON.stringify(paths,null,2)+';\n')
  pending.set('llms.txt',read('llms.txt').replace(/## Case studies[\s\S]*?## Pages/,()=> '## Case studies\n'+links.join('\n')+'\n\n## Pages'))
  pending.set('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'+sitemap.join('\n')+'\n</urlset>\n')
  for(const [file,html] of pending){
    fs.mkdirSync(require('node:path').dirname(file),{recursive:true})
    fs.writeFileSync(file,html)
  }
}
build().catch(error=>{console.error(error);process.exitCode=1})
