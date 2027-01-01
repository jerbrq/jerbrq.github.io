function pagePhotoSize(node,pic){
  if(!pic?.pageWidth&&!pic?.pageAlign)return
  node.style.width=Math.min(100,Math.max(10,pic.pageWidth||100))+'%'
  const align=pic.pageAlign||'center'
  node.style.marginInline=align==='left'?'0 auto':align==='right'?'auto 0':'auto'
  node.style.setProperty('--photo-position',align)
  node.style.alignSelf='center'
}
(function render(data){
  const vehiclePaths={
    plane:'M21 3Q20 2 17 4L13 8 3 6 1 8 10 12 6 17 2 16 1 17 5 20 7 23 8 22 7 18 12 14 16 23 18 21 16 11 20 7Q22 4 21 3Z',
    train:'M5 5Q5 2 12 2T19 5V16Q19 19 16 19H8Q5 19 5 16ZM5 12H19M12 5V12M5 5H19M9 19L6 22M15 19L18 22M8.5 15.5H9M15 15.5H15.5',
    bus:'M3 17V7Q3 4 6 4H18Q21 4 21 7V17Q21 19 19 19H5Q3 19 3 17ZM3 7H21M3 13H21M6 16H7M17 16H18M6 19V21M18 19V21M1 9V12M23 9V12',
    ferry:'M3 18L1 13 12 9 23 13 21 18M12 9V17M5 11V6H19V11M9 6V3H15V6M2 21Q4.5 18 7 21Q9.5 23 12 20Q14.5 23 17 21Q19.5 18 22 21',
    car:'M3 18V13L6 6Q7 5 9 5H15Q17 5 18 6L21 13V18ZM4 11H20M6 15H8M16 15H18M5 18V20M19 18V20'
  }
  function vehicleIcon(parent,type){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    svg.setAttribute('width','17')
    svg.setAttribute('height','17')
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',vehiclePaths[type])
    path.setAttribute('fill',type==='plane'?'currentColor':'none')
    path.setAttribute('stroke','currentColor')
    path.setAttribute('stroke-width',type==='plane'?'0.8':'1.85')
    path.setAttribute('stroke-linecap','round')
    path.setAttribute('stroke-linejoin','round')
    svg.append(path)
    parent.append(svg)
  }
  const find=s=>document.querySelector(s)
  function add(parent,tag,text='',cls=''){
    const el=document.createElement(tag)
    el.className=cls
    el.textContent=text
    parent.append(el)
    return el
  }
  function photoArea(after,record,field,fallback=''){
    const area=document.createElement('div')
    area.className='photo-area'
    area.dataset.area=field
    after.after(area)
    if(record[field]||fallback||record.inserts?.some(p=>p.field===field))storyText(area,record,field,fallback)
    return area
  }
  photoArea(find('#desk>p'),data,'deskNotes')
  find('#life>p').remove()
  for(const [id,field] of Object.entries({life:'bio',contact:'contact',travel:'travelIntro',engineering:'engineeringIntro',timeline:'calendarIntro',photography:'photoIntro'})){
    photoArea(find('#'+id+'>h1'),data,field)
  }
  const greeting=find('#life>h1')
  const intro=document.createElement('div')
  intro.className='about-intro'
  greeting.before(intro)
  intro.append(greeting,find('#life>.photo-area'))
  window.renderEventBody=(parent,event)=>storyText(parent,event,'body')

  const blank='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1450" height="1000"><rect width="100%" height="100%" fill="white"/></svg>')
  function projectImage(post){
    return document.documentElement.classList.contains('night')&&post.darkImage?post.darkImage:post.image||blank
  }
  const routes=new Map()
  const journal=add(find('#life'),'div','','journal')
  const entries=data.journal
  if(entries.length)add(journal,'h2','Journal')
  for(const key of ['journal','trips','professional','personal']){
    const parent=key==='journal'?journal:find(key==='trips'?'.trips':'#'+key)
    const compact=key==='trips'||key==='journal'
    if(!compact&&!data[key].length){
      add(parent,'h2','Projects')
      add(parent,'p','No projects yet.')
    }
    for(const post of (key==='journal'?entries:data[key]))renderStory(parent,key,post,compact)
  }
  function travelLeg(parent,from,to,leg,date,phase){
    if(window.localEditor?.travelBookings?.[leg.id])leg={...leg,...window.localEditor.travelBookings[leg.id]}
    if(!leg.mode)return
    const duration=leg.duration?(leg.booked?'':'~')+leg.duration:''
    const day=new Date(date+'T12:00')
    const route=from+' → '+to
    const short=name=>({'Cortina d’Ampezzo':'Cortina','Riva del Garda':'Riva','Los Angeles':'LAX'})[name]||name
    const mode=/flight/i.test(leg.mode)?'Flight':/train/i.test(leg.mode)?(/bus/i.test(leg.mode)?'Rail + bus':'Train'):/coach/i.test(leg.mode)?'Coach':/ferry/i.test(leg.mode)?'Ferry':'Transfer'
    const row=add(parent,'button','','travel-leg')
    row.type='button'
    row.setAttribute('aria-haspopup','dialog')
    const when=day.toLocaleDateString('en-US',{month:'short',day:'numeric'})
    row.setAttribute('aria-label',[when,route,leg.mode,leg.booked?'Booked':null,duration,'Travel details'].filter(Boolean).join(', '))
    add(row,'span',when,'leg-date')
    add(row,'span',short(from)+' → '+short(to),'leg-route')
    if(leg.booked)add(row,'span','✓','leg-booked').title='Booked'
    const badge=add(row,'span','','leg-mode')
    const vehicles=leg.mode.match(/flight|train|coach|bus|ferry|road/gi)||['road']
    for(const name of vehicles)vehicleIcon(badge,({flight:'plane',coach:'bus',road:'car'})[name.toLowerCase()]||name.toLowerCase())
    add(badge,'span',/^bus and train/i.test(leg.mode)?'Bus + rail':mode)
    if(leg.duration)add(row,'span',duration,'leg-time')
    row.onclick=()=>{
      const modal=add(document.body,'dialog','','leg-popup')
      modal.setAttribute('aria-labelledby','leg-title')
      const close=add(modal,'button','×','leg-close')
      close.type='button'
      close.setAttribute('aria-label','Close travel details')
      close.onclick=()=>modal.close()
      add(modal,'div',day.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}),'leg-when')
      add(modal,'h2',route).id='leg-title'
      add(modal,'strong',(leg.booked?'Booked  ·  ':'')+leg.mode+(duration?'  ·  '+duration:'')+(phase?'  ·  Next phase: '+phase:''))
      if(leg.durationNote)add(modal,'p',leg.durationNote,'duration-note')
      if(leg.arrival)add(modal,'p',leg.arrival)
      if(leg.operator&&/^https:\/\//.test(leg.routeUrl)){
        const link=add(modal,'a',leg.operator+' ↗')
        link.href=leg.routeUrl
        link.target='_blank'
        link.rel='noopener noreferrer'
      }
      add(modal,'small',leg.booked?(leg.bookingNote||'Booked'): 'Suggested route. Confirm schedules and seasonal service before booking.')
      modal.onclick=e=>{
        const r=modal.getBoundingClientRect()
        if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
      }
      modal.onclose=()=>{modal.remove();row.focus({preventScroll:true})}
      modal.showModal()
    }
  }
  function renderPhases(panel,trip){
    const bar=add(panel,'div','','phase-tabs')
    bar.role='tablist'
    bar.setAttribute('aria-label','Trip phases')
    const groups=trip.phases.map(([name,start],i)=>{
      const tab=add(bar,'button')
      tab.type='button'
      tab.role='tab'
      tab.id='phase-'+trip.id+'-'+i
      add(tab,'small','Phase '+(i+1))
      add(tab,'span',name)
      const group=add(panel,'div','','trips days phase-days')
      group.role='tabpanel'
      group.id=tab.id+'-panel'
      tab.setAttribute('aria-controls',group.id)
      group.setAttribute('aria-labelledby',tab.id)
      const days=trip.days.filter(d=>(!i||d.date>=start)&&(!trip.phases[i+1]||d.date<trip.phases[i+1][1]))
      const nights=days.reduce((n,d)=>n+1+(Date.parse(d.endDate||d.date)-Date.parse(d.date))/86400000,0)
      const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'})
      const end=trip.phases[i+1]?.[1]||new Date(Date.parse(days.at(-1)?.endDate||days.at(-1)?.date||start)+86400000).toISOString().slice(0,10)
      add(group,'div',fmt.formatRange(new Date(start+'T12:00'),new Date(end+'T12:00'))+'  ·  '+nights+' nights','phase-range')
      const city=d=>d.title.split(' · ')[0]
      for(const day of days){
        const j=trip.days.indexOf(day)
        travelLeg(group,j?city(trip.days[j-1]):'Los Angeles',city(day),day,j?day.date:start)
        renderStory(group,'days',day,true,true)
      }
      if(days.length){
        const last=days.at(-1), next=trip.days[trip.days.indexOf(last)+1]
        if(next){
          travelLeg(group,city(last),city(next),next,next.date,trip.phases[i+1]?.[0])
          const go=add(group,'button','Continue to '+trip.phases[i+1][0]+' →','phase-forward')
          go.onclick=()=>{show(i+1);groups[i+1].tab.focus();bar.scrollIntoView({block:'start'})}
        }else if(trip.returnLeg)travelLeg(group,city(last),'Los Angeles',trip.returnLeg,trip.returnLeg.date)
      }
      tab.onclick=()=>show(i)
      tab.onkeydown=e=>{
        const n=trip.phases.length
        const next={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key]
        if(next!==undefined){e.preventDefault();show(next);groups[next].tab.focus()}
      }
      return {tab,group}
    })
    function show(active){
      groups.forEach(({tab,group},i)=>{
        tab.setAttribute('aria-selected',String(i===active))
        tab.tabIndex=i===active?0:-1
        group.hidden=i!==active
      })
    }
    show(0)
  }
  function showLinks(parent,post){
    if(!post.links?.length)return
    const list=add(parent,'div','','story-links')
    for(const link of post.links){
      let url
      try{url=new URL(link.url)}catch{continue}
      if(!['http:','https:'].includes(url.protocol))continue
      const a=add(list,'a',(link.title||url.hostname)+' ↗')
      a.href=url.href
      a.target='_blank'
      a.rel='noopener noreferrer'
    }
  }
  function storyText(parent,post,key,fallback=''){
    const text=post[key]||''
    const entries=(post.inserts||[]).filter(p=>p.field===key).sort((a,b)=>a.offset-b.offset)
    if(!entries.length)return add(parent,'p',text||fallback)
    const wrap=add(parent,'div','','inserted-text')
    let start=0
    for(const pic of entries){
      if(pic.offset>start)add(wrap,'p',text.slice(start,pic.offset))
      const b=add(wrap,'button','','inserted-photo')
      b.type='button'
      const img=add(b,'img')
      img.loading='lazy'
      pagePhotoSize(b,pic)
      img.src=pic.thumb||pic.image
      img.alt=post.title||'View photo'
      b.onclick=()=>openImage(img,pic.image,img.alt)
      start=pic.offset
    }
    if(start<text.length)add(wrap,'p',text.slice(start))
  }
  function renderStory(parent,key,post,compact,planned=false){
      const trip=key==='trips'
      const item=add(parent,trip?'article':'details','','project')
      const gimbl=key==='personal'&&post.id==='1a1665b0-9b68-4f9d-9feb-302e6daca0a6'
      if(gimbl)item.id='gimbl'
      if(key==='days')item.dataset.dayId=post.id
      const summary=add(item,trip?'a':'summary')
      if(trip)summary.href='#travel/'+encodeURIComponent(post.id)
      if(post.image||post.previewPhoto||key!=='journal'||window.localEditor||new URLSearchParams(location.search).has('editing')){
        const photo=add(summary,compact?'span':'button','',compact?'trip-photo':'project-photo'+(post.sample?'':' website'))
        if(!compact){
          photo.type='button'
          photo.ariaLabel='Enlarge image for '+post.title
          const thumb=add(photo,'img')
          thumb.loading='lazy'
          thumb.src=post.previewPhoto?.thumb||post.previewPhoto?.image||post.thumb||post.image||blank
          photo.onclick=e=>{
            e.preventDefault()
            e.stopPropagation()
            openImage(thumb,post.previewPhoto?.image||projectImage(post),post.title)
          }
        }else{
          const chosen=trip&&post.days?.find(day=>day.id===post.previewDay&&day.image)
          const preview=post.previewPhoto||chosen||(post.image?post:!post.flagGrid&&post.days?.find(day=>day.image))
          const index=post.previewPhoto?0:chosen||key==='days'?post.previewIndex:preview?.previewIndex
          const flag=post.flag||post.days?.[0]?.flag
          if(trip&&post.flagGrid&&!preview){
            const icon=add(photo,'img')
            icon.alt='European Union flag'
            const stars=Array.from({length:12},(_,i)=>{
              const angle=i*Math.PI/6
              return '<path transform="translate('+(90+40*Math.sin(angle))+' '+(60-40*Math.cos(angle))+')" d="M0 -6.67 3.92 5.39 -6.34 -2.06 6.34 -2.06 -3.92 5.39Z"/>'
            }).join('')
            icon.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 0 120 120" fill="#fc0"><path fill="#039" d="M0 0H180V120H0Z"/>'+stars+'</svg>')
          }else if(!preview&&flag){
            photo.classList.add('country-flag')
            const img=add(photo,'img')
            img.alt=''
            img.src=flag
          }
          if(preview){
            const img=add(photo,'img')
            img.alt=''
            img.loading='lazy'
            img.src=(index>0&&(preview.extraThumbs?.[index-1]||preview.extras?.[index-1]))||preview.thumb||preview.image
          }
        }
      }
      const text=compact?add(summary,'span'):summary
      if(key==='days'&&post.endDate&&post.endDate>post.date){
        const dates=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'})
        add(text,'small',dates.formatRange(new Date(post.date+'T12:00:00'),new Date(post.endDate+'T12:00:00')))
      }else if(post.date)add(text,'small',key==='days'
        ? new Date(post.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})
        : post.date)
      add(text,'span',post.title,'project-title')
      add(text,'span',post.summary,compact?'trip-preview':'project-description')
      add(summary,'span',compact?'':'Details','project-toggle')
      if(trip){
        const panel=add(find('#travel'),'div','','trip-detail')
        routes.set(summary.hash.slice(1),panel)
        add(panel,'a','← All trips','all-trips').href='#travel'
        add(panel,'h1',post.title)
        photoArea(panel.querySelector('h1'),post,'body',post.summary)
        if(post.image){
          const cover=add(panel,'img','','trip-cover')
          cover.loading='lazy'
          pagePhotoSize(cover,post)
          cover.src=post.image
          cover.alt=post.title
        }
        showLinks(panel,post)
        if(post.phases?.length&&post.days?.length)return renderPhases(panel,post)
        const days=add(panel,'div','','trips days')
        if(!post.days?.length)add(days,'p','Day-by-day notes coming soon.')
        else for(const day of post.days)renderStory(days,'days',day,true)
        return
      }
      const body=add(item,'div','','project-body')
      if(gimbl){
        if(location.hash==='#engineering/gimbl')item.open=true
        const host=add(body,'div','','gimbl-preview')
        const observer=new IntersectionObserver(entries=>{
          if(!entries.some(entry=>entry.isIntersecting))return
          observer.disconnect()
          if(typeof T!=='undefined')mountGimbl(host)
          else window.addEventListener('DOMContentLoaded',()=>mountGimbl(host),{once:true})
        })
        observer.observe(host)
      }
      if(key==='days'&&post.image){
        const images=[post.image,...(post.extras||[])]
        const grid=add(body,'div','','day-gallery')
        grid.style.setProperty('--count',Math.min(4,images.length))
        images.forEach((url,i)=>{
          const button=add(grid,'button')
          button.type='button'
          const img=add(button,'img')
          img.loading='lazy'
          img.alt=post.title+' · Photo '+(i+1)
          pagePhotoSize(button,i?post.extraFrames?.[i-1]:post)
          img.src=(i?post.extraThumbs?.[i-1]:post.thumb)||url
          button.onclick=()=>openImage(img,url,img.alt)
        })
      }else if(post.image){
        const large=add(body,'img')
        pagePhotoSize(large,post)
        large.loading='lazy'
        large.src=post.image
        if(!compact){
          large.alt=post.title
          large.tabIndex=0
          large.role='button'
          large.onclick=()=>openImage(large,projectImage(post),post.title)
          large.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();large.click()}}
        }
      }
      if(post.darkImage){
        for(const image of item.querySelectorAll('img')){
          if(post.previewPhoto&&image.closest('summary'))continue
          const stack=document.createElement('span')
          stack.className='project-shots'
          image.replaceWith(stack)
          stack.append(image)
          const night=add(stack,'img')
          night.alt=''
          night.src=post.darkImage
        }
      }
      if(planned){
        const plan=add(body,'div','','stop-plan')
        for(const [label,value] of [['Accommodations',post.accommodations||'No lodging added yet.'],[post.mode?'Getting around':'Transportation',post.transportation],['Things to do',post.body]]){
          const block=add(plan,'div')
          add(block,'h3',label)
          storyText(block,post,['accommodations','transportation','body'][plan.children.length-1],value||'To plan')
        }
      }else storyText(body,post,'body')
      if(key==='days'&&post.outings?.length){
          const list=add(body,'div','','outings')
          add(list,'h3','Day trips')
          for(const trip of post.outings){
            const row=add(list,'div','','outing')
            const button=add(row,'button')
            button.type='button'
            button.setAttribute('aria-expanded','false')
            const date=new Date(trip.date+'T12:00')
            add(button,'span',Number.isNaN(+date)?'Flexible':date.toLocaleDateString('en-US',{month:'short',day:'numeric'}),'outing-date')
            add(button,'strong',trip.title)
            add(button,'span',trip.status,'outing-status')
            const info=add(row,'div','','outing-info')
            info.hidden=true
            storyText(info,trip,'notes')
            if(/^https?:\/\/[^/\s]+/i.test(trip.url)&&URL.canParse(trip.url)){
              const a=add(info,'a',new URL(trip.url).hostname.replace(/^www\./,'')+' ↗')
              a.href=trip.url
              a.target='_blank'
              a.rel='noopener noreferrer'
            }
            button.onclick=()=>{
              info.hidden=!info.hidden
              button.setAttribute('aria-expanded',String(!info.hidden))
            }
          }
        }
      if(post.tags)add(body,'small',post.tags)
      showLinks(body,post)
  }
  function travelMap(){
    const map=add(find('#travel'),'div','','travel-map')
    find('#travel>.trips').before(map)
    const chart=add(map,'div','','world')
    const ns='http://www.w3.org/2000/svg'
    function svg(parent,tag,attrs){
      const node=document.createElementNS(ns,tag)
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
      parent.append(node)
      return node
    }
    const canvas=svg(chart,'svg',{viewBox:'0 0 1000 400','aria-hidden':true})
    const tools=add(map,'div','','atlas-tools')
    map.prepend(tools)
    const tip=add(chart,'span','','atlas-tip')
    tip.hidden=true
    const result=add(map,'div','','atlas-result')
    result.setAttribute('aria-live','polite')
    const countries={
      USA:[-100,39,'trips0'],TWN:[121,24,'trips1'],GBR:[-3,55,'trips2'],
      PRT:[-8,39],ESP:[-4,40],FXX:[2,47,'trips3'],CHE:[8,47,'trips3'],ITA:[12,43],
      HRV:[16,45],BEL:[4.5,50.6],NLD:[5.5,52.5],VAT:[12.45,41.9]
    }
    const europe=data.trips.find(t=>t.id==='aa1c7704-ca67-4f2e-a010-330c4d4086da')
    const buttons=['World','Europe','U.S. states','Asia-Pacific'].map((label,i)=>{
      const b=add(tools,'button',label)
      b.onclick=()=>draw(i)
      return b
    })
    const key=add(map,'div','','map-key')
    add(key,'span','Visited','visited')
    const manual=new Set(data.visitedPlaces||[])
    let saveVisits
    map.enableVisitEditing=changed=>{
      saveVisits=changed
      const hint=add(map,'small','Select a country or state to mark it visited. Select it again to undo.')
      hint.style.display='block'
      hint.style.textAlign='center'
      tools.after(hint)
      draw(0)
    }
    function draw(mode){
      const us=mode===2,close=mode===1
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)))
      tip.hidden=true
      result.replaceChildren()
      canvas.replaceChildren()
      canvas.setAttribute('viewBox',us?'-20 -20 890 585':close?'465 65 100 75':mode===3?'655 65 350 310':'0 0 1000 400')
      const land=svg(canvas,'g',{class:'land'})
      const pins=svg(canvas,'g',{})
      let selected
      const places=us?window.stateLand:{...window.travelLand,VAT:{name:'Vatican City',d:''},HKG:{name:'Hong Kong',d:'',point:[114.17,22.32]},TCA:{name:'Turks and Caicos',d:'',point:[-71.8,21.75]}}
      for(const [code,{name,d,point}] of Object.entries(places)){
        // Small places need their own target even when a visit is unchecked.
        const path=point?svg(pins,'circle',{cx:500+point[0]*25/9,cy:(84-point[1])*25/9,r:mode===3?4:7}):svg(land,'path',{d})
        const [lon,lat,id]=us?(code==='HI'?[0,0,'trips0']:[]):countries[code]||[]
        const trips=[data.trips.find(t=>t.id===id),!us&&lon!=null&&(!id||id==='trips3')&&europe].filter(Boolean)
        const visited=trips.some(trip=>trip.days?.some(stop=>{
          if(trip===europe){
            const country=code==='NLD'?'Netherlands':name
            if(code==='VAT'){
              if(!stop.title.startsWith('Rome ·'))return false
            }else if(!stop.title.endsWith(' · '+country))return false
          }
          return new Date(stop.date+'T00:00:00')<=new Date()
        }))
        const place=us?'US-'+code:code
        const marked=manual.has(place)
        const tone=visited||marked?'visited':''
        if(!us)path.dataset.country=code
        if(saveVisits&&(d||point)){
          path.setAttribute('role','button')
          path.setAttribute('tabindex','0')
          path.setAttribute('aria-label',name)
          path.setAttribute('aria-pressed',String(!!tone))
          path.onkeydown=e=>{
            if(e.key==='Enter'||e.key===' '){
              e.preventDefault()
              if(!e.repeat)choose()
            }
          }
        }
        path.setAttribute('class',tone||(point?'unvisited-point':''))
        let dot
        if(tone&&lon!=null){
          dot=svg(pins,'circle',{cx:us?254:500+lon*25/9,cy:us?495:(84-lat)*25/9,r:close?1.2:us?10:mode===3?4:lon>30||lon< -30?9:4.6,class:tone})
        }
        function choose(){
          tip.hidden=true
          selected?.classList.remove('selected')
          selected=path
          path.classList.add('selected')
          result.replaceChildren()
          if(saveVisits){
            if(visited){
              result.textContent=name+' is marked visited by an existing trip.'
              return
            }
            if(marked)manual.delete(place)
            else manual.add(place)
            if(manual.size)data.visitedPlaces=[...manual].sort()
            else delete data.visitedPlaces
            saveVisits()
            const focused=document.activeElement===path
            draw(mode)
            if(focused)canvas.querySelector(us?'[data-state="'+code+'"]':'[data-country="'+code+'"]')?.focus({preventScroll:true})
            result.textContent=name+(marked?' removed from visited places.':' marked as visited.')
            return
          }
          if(code==='USA')return draw(2)
          if(trips.length===1){location.hash='travel/'+encodeURIComponent(trips[0].id);return}
          add(result,'strong',name)
          if(!trips.length)add(result,'span',marked?'Visited':'No trips yet')
          for(const t of trips)add(result,'a',t.title+' →').href='#travel/'+encodeURIComponent(t.id)
        }
        if(us)path.dataset.state=code
        for(const target of [path,dot].filter(Boolean)){
          target.onclick=choose
          target.onmouseenter=e=>{
            if(e.sourceCapabilities?.firesTouchEvents)return
            if(!us&&code==='USA')path.style.transform='none'
            path.classList.add('lit')
            dot?.classList.add('lit')
            tip.textContent=name
            tip.hidden=false
          }
          target.onmousemove=e=>{
            const box=chart.getBoundingClientRect()
            tip.style.left=Math.max(64,Math.min(box.width-64,e.clientX-box.left))+'px'
            tip.style.top=e.clientY-box.top+'px'
          }
          target.onmouseleave=()=>{
            path.classList.remove('lit')
            dot?.classList.remove('lit')
            tip.hidden=true
          }
        }
      }
    }
    draw(0)
  }
  if(window.travelLand)travelMap()
  window.showTrip=route=>{
    const map=find('.travel-map')
    if(map)map.hidden=routes.has(route)
    const current=routes.get(route)
    find('#travel>h1').hidden=!!current
    find('#travel>.photo-area').hidden=!!current
    find('#travel>.trips').hidden=!!current
    for(const panel of routes.values())panel.hidden=panel!==current
  }
  window.showTrip(location.hash.slice(1))
  const education=find('#education')
  data.education??=[]
  if(!data.education.length){
    add(education,'h2','Education')
    add(education,'p','No credentials listed yet.')
  }
  const diploma=add(document.body,'dialog','','diploma-view')
  diploma.setAttribute('aria-label','Image viewer')
  const close=add(diploma,'button','Close ×')

  const zoom=add(diploma,'button','Zoom in','zoom-toggle')
  const stage=add(diploma,'div','','diploma-stage')
  const full=add(stage,'img')
  function setZoom(on){
    stage.classList.toggle('zoomed',on)
    zoom.textContent=on?'Fit image':'Zoom in'
    stage.scrollTo((stage.scrollWidth-stage.clientWidth)/2,(stage.scrollHeight-stage.clientHeight)/2)
  }
  zoom.onclick=full.onclick=()=>setZoom(!stage.classList.contains('zoomed'))
  let source,transition,closing=false
  function animateDiploma(back){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      if(back)diploma.close()
      return
    }
    const a=source.getBoundingClientRect(),b=full.getBoundingClientRect()
    const ratio=source.naturalWidth?source.naturalWidth/source.naturalHeight:a.width/a.height
    const scale=Math.min(a.width,a.height*ratio)/Math.min(b.width,b.height*ratio)
    const x=a.left+a.width/2-b.left-b.width/2,y=a.top+a.height/2-b.top-b.height/2
    const options={duration:360,easing:'cubic-bezier(.22,.7,.22,1)',direction:back?'reverse':'normal'}
    transition=full.animate([{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}],options)
    diploma.animate([{backgroundColor:'transparent'},{backgroundColor:'#16181b'}],options)
    for(const control of [close,zoom])control.animate([{opacity:0},{opacity:1}],options)
    if(back)transition.onfinish=()=>diploma.close()
  }
  function openImage(thumb,url,title){
    source=thumb
    full.src=url
    full.alt=title
    diploma.showModal()
    setZoom(false)
    animateDiploma(false)
  }
  function dismiss(){
    if(closing)return
    closing=true
    if(transition?.playState==='running'){
      for(const animation of diploma.getAnimations({subtree:true}))animation.reverse()
      transition.onfinish=()=>diploma.close()
    }else animateDiploma(true)
  }
  close.onclick=dismiss
  diploma.oncancel=e=>{e.preventDefault();dismiss()}
  diploma.onclose=()=>{
    closing=false
    full.removeAttribute('src')
  }
  window.addEventListener('hashchange',()=>diploma.close())
  const photos=add(education,'div','','degree-photos')
  for(const degree of data.education){
    const figure=add(photos,'figure')
    const open=add(figure,'button','','degree-open')
    open.ariaLabel=degree.title
    pagePhotoSize(open,degree)
    const thumb=add(open,'img')
    thumb.loading='lazy'
    thumb.src=degree.thumb||degree.image||blank
    thumb.alt=degree.title
    open.onclick=()=>openImage(thumb,degree.image||blank,degree.title)
    const caption=add(figure,'figcaption')
    add(caption,'span',degree.title,'project-title')
    add(caption,'span',degree.school,'project-description')
    photoArea(caption,degree,'description')
    if(degree.imageBelow)figure.append(open)
  }
  if(data.resume){
    const link=find('#resume a')
    link.href=data.resume
    link.download='Jeremy-Bourque-Resume.pdf'
    const preview=find('#resume img')
    if(data.resumeUpdated){
      const [year,month,day]=data.resumeUpdated.split('-')
      const note=document.createElement('time')
      note.dateTime=data.resumeUpdated
      note.textContent='Last Updated: '+month+'/'+day+'/'+year
      preview.before(note)
    }
    if(data.resumePreview){
      preview.loading='lazy'
      preview.src=data.resumePreview
      preview.alt='Jeremy Bourque — Resume. Download the PDF below for selectable text.'
    }else preview.remove()
  }
  photoArea(find('#resume').lastElementChild,data,'resumeNotes')
})(window.siteContent)

// Lightweight version of Gimbl's bundled bearing support example.
function gimblAssembly(T){
 const model=new T.Group()
 function part(geometry,name,color){
   const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,metalness:.22,roughness:.48,side:T.DoubleSide}))
   mesh.name=name
   mesh.position.y=-35
   mesh.userData.finish=color
   model.add(mesh)
 }
function circle(r,x=0,y=0){
 const h=new T.Path()
 h.absarc(x,y,r,0,2*Math.PI)
 // Close sampled loops exactly so bevels have no near-zero seam segment.
 const sample=h.getPoints.bind(h)
 h.getPoints=n=>{const vertices=sample(n);vertices.at(-1).copy(vertices[0]);return vertices}
 return h
}
function extrude(s,d){return new T.ExtrudeGeometry(s,{depth:d,curveSegments:32,bevelThickness:.55,bevelSize:.55,bevelSegments:3}).translate(0,0,-d/2)}
function ring(r,h,d){
 let s=new T.Shape();s.getPoints=circle(r).getPoints
 if(h)s.holes.push(circle(h))
 return extrude(s,d).translate(0,41,0)
}
 let s=new T.Shape()
 s.moveTo(-74,-24);s.lineTo(74,-24);s.quadraticCurveTo(80,-24,80,-18);s.lineTo(80,18);s.quadraticCurveTo(80,24,74,24);s.lineTo(-74,24);s.quadraticCurveTo(-80,24,-80,18);s.lineTo(-80,-18);s.quadraticCurveTo(-80,-24,-74,-24)
 for(let x of [-64,64])s.holes.push(circle(7,x))
 part(extrude(s,11).rotateX(-Math.PI/2),'Mounting plate',0x477ba6)
 s=new T.Shape();s.moveTo(-51,6.1);s.lineTo(-34,48);s.absarc(0,41,34.71,Math.PI-.204,.204,true);s.lineTo(51,6.1);s.closePath();s.holes.push(circle(24.6,0,41))
 part(extrude(s,34),'Housing',0x366a96)
 part(ring(23.5,16,41),'Bronze sleeve',0xd99948)
 part(ring(15,0,107),'Shaft',0xb4c2cf)
 return model
}

function mountGimbl(host){
  function make(parent,tag,cls,label=''){
    const node=document.createElement(tag)
    node.className=cls
    node.textContent=label
    parent.append(node)
    return node
  }
  const head=make(host,'div','gimbl-head')
  make(head,'strong','','GIMBL')
  make(head,'span','','Bearing support')
  make(head,'small','','Geometry preview')
  const stage=make(host,'div','gimbl-stage')
  const canvas=make(stage,'canvas','')
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','Bearing support. Drag or use arrow keys to rotate.')
  const tip=make(stage,'div','gimbl-tip','Drag to rotate · Select a part below to isolate it')
  const tools=make(host,'div','gimbl-tools')
  const model=gimblAssembly(T)
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-100,100,100,-100,1,1200)
  const light=new T.DirectionalLight(0xffffff,2.4)
  light.position.set(3,6,5)
  scene.add(model,light,new T.HemisphereLight(0xffffff,0xa3b5ce,2))
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
  const renderer=gl?new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true}):null
  renderer?.setPixelRatio(Math.min(devicePixelRatio,2))
  let yaw=.59,pitch=.38,active=-1
  function draw(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w||!h)return
    const unit=Math.min(w/205,h/182)
    model.rotation.set(pitch,-yaw,0,'XYZ')
    if(renderer){
      cam.position.z=450
      cam.left=-(cam.right=w/(2*unit))
      cam.bottom=-(cam.top=h/(2*unit))
      cam.updateProjectionMatrix()
      renderer.setSize(w,h,false)
      renderer.render(scene,cam)
    }else drawBearing2D(canvas,model,w,h,unit)
  }
  const buttons=['Assembly',...model.children.map(m=>m.name)].map((name,i)=>{
    const button=make(tools,'button','',name)
    button.type='button'
    button.onclick=()=>select(i-1)
    return button
  })
  function select(index){
    active=index
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active+1)))
    model.children.forEach((m,i)=>{
      m.visible=active===-1||i===active
      m.position.y=active===-1?-35:i===0?0:-41
    })
    draw()
  }
  const reset=make(tools,'button','','Reset view')
  reset.type='button'
  reset.onclick=()=>{yaw=.59;pitch=.38;select(-1)}
  function rotate(x,y){
    yaw-=x
    pitch=Math.max(-1.57,Math.min(1.57,pitch+y))
    draw()
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    canvas.setPointerCapture(e.pointerId)
    let x=e.clientX,y=e.clientY
    canvas.onpointermove=m=>{
      if(m.pointerId!==e.pointerId)return
      rotate((m.clientX-x)*.012,(m.clientY-y)*.012)
      x=m.clientX;y=m.clientY
    }
  }
  canvas.onlostpointercapture=()=>{canvas.onpointermove=null}
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key]
    if(delta){e.preventDefault();rotate(...delta)}
  }
  select(-1)
  new ResizeObserver(draw).observe(stage)
}

// Painter's algorithm for browsers where hardware acceleration is disabled.
function drawBearing2D(canvas,model,w,h,unit){
  const ctx=canvas.getContext('2d')
  canvas.width=w*2;canvas.height=h*2
  ctx.setTransform(2*unit,0,0,-2*unit,w,h)
  model.updateMatrixWorld(true)
  const faces=[]
  for(const mesh of model.children){
    if(!mesh.visible)continue
    const points=mesh.geometry.attributes.position
    const point=i=>new T.Vector3().fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld)
    for(let i=0;i<points.count;i+=3){
      const a=point(i),b=point(i+1),c=point(i+2)
      const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      if(n.z<=0)continue
      const shade=.66+.48*Math.max(0,.36*n.x+.72*n.y+.59*n.z)
      const rgb=[16,8,0].map(k=>Math.round((mesh.userData.finish>>k&255)*shade))
      faces.push({a,b,c,z:a.z+b.z+c.z,color:'rgb('+rgb+')'})
    }
  }
  ctx.lineWidth=.55/unit
  for(const {a,b,c,color} of faces.sort((a,b)=>a.z-b.z)){
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath()
    ctx.fillStyle=ctx.strokeStyle=color
    ctx.fill();ctx.stroke()
  }
}
