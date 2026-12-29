function editingFields({privateReady=false,data,el,button,apply,send,changed}){
  const $=s=>document.querySelector(s)
  const mirrors=new WeakMap()
  const hints={bio:'Write about yourself',contact:'Add your public contact details',title:'Title',summary:'Short preview',body:'Write here',tags:'Skills or tools',school:'School',notes:'Notes',status:'Timing',accommodations:'Where to stay',transportation:'Getting around'}
  function inline(node,key,record=data){
    if(!node)return
    node.textContent=record[key]||''
    node.contentEditable='plaintext-only'
    node.classList.add('writable')
    node.dataset.hint=hints[key]||key
    node.setAttribute('aria-label',node.dataset.hint)
    node.setAttribute('role','textbox')
    const peers=mirrors.get(record)||[]
    mirrors.set(record,peers)
    peers.push({node,key})
    node.onclick=e=>{e.stopPropagation();if(node.closest('summary'))e.preventDefault()}
    node.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Enter'&&['title','school','tags'].includes(key)){e.preventDefault();node.blur()}
    }
    node.oninput=()=>{
      record[key]=node.innerText.replace(/\n$/,'')
      for(const other of peers)if(other.key===key&&other.node!==node)other.node.textContent=record[key]
      changed()
    }
    node.onblur=()=>{
      if(key==='title'&&!record[key]?.trim()){
        node.textContent='Untitled'
        node.oninput()
      }
    }
  }
  $('.travel-map')?.enableVisitEditing?.(changed)
  inline($('#life>p'),'bio')
  if(!$('.contact-copy')){
    const p=document.createElement('p')
    p.className='contact-copy'
    $('#contact h1').after(p)
  }
  inline($('.contact-copy'),'contact')
  const modal=el(document.body,'div','','cms-modal inline-panel')
  modal.hidden=true
  modal.close=()=>{
    modal.dispatchEvent(new Event('close'))
    modal.replaceChildren()
    modal.hidden=true
  }
  let trigger
  document.addEventListener('click',e=>{trigger=e.target.closest('.edit-tools,.degree-open,.cms,.gallery button')},true)
  window.addEventListener('hashchange',()=>modal.close())
  const names={education:'education entry',photos:'photograph',trips:'trip',days:'day',events:'event',journal:'journal entry',personal:'personal project',professional:'professional project',resume:'résumé'}
  async function upload(file){
    if(file.size>=40*1024*1024)throw Error('Choose a file smaller than 40 MB.')
    if(file.type==='application/pdf')return send('upload',file)
    const bitmap=await createImageBitmap(file)
    const ratio=bitmap.width/bitmap.height
    async function jpeg(width,quality){
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=Math.round(width/ratio)
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
      if(!blob)throw Error('Unable to resize this picture.')
      return send('upload',blob)
    }
    try{
      const image=await jpeg(bitmap.width,.95)
      return {ratio,image,thumb:bitmap.width>900?await jpeg(900,.84):image}
    }finally{bitmap.close()}
  }
  function dayPhotos(form,day,trip){
    const pictures=[day.image,...(day.extras||[])].filter(Boolean).map((image,i)=>({
      image,thumb:(i?day.extraThumbs?.[i-1]:day.thumb)||image
    }))
    let primary=pictures[day.previewIndex||0]
    let cover=trip.previewDay===day.id?pictures[trip.previewIndex||0]:null
    const file=el(form,'input')
    file.type='file'
    file.multiple=true
    file.accept='image/jpeg,image/png,image/webp'
    file.ariaLabel='Add photos'
    el(form,'small','Add one or more photos. Choose a preview for this card. Trip preview appears on the Travel page.')
    const grid=el(form,'div','','photo-choices')
    function render(){
      grid.replaceChildren()
      pictures.forEach((pic,i)=>{
        const tile=el(grid,'div')
        const img=el(tile,'img')
        img.src=pic.thumb
        img.alt=pic.file?.name||'Photo '+(i+1)
        function choice(label,active,select){
          const b=button(tile,label,()=>{select();render()},active?'accent':'')
          b.setAttribute('aria-pressed',String(active))
        }
        choice(trip.stops?'Stop preview':'Day preview',primary===pic,()=>primary=pic)
        choice('Trip preview',cover===pic,()=>cover=pic)
        button(tile,'Remove',()=>{
          pictures.splice(i,1)
          if(primary===pic)primary=pictures[0]
          if(cover===pic)cover=pictures[0]
          if(pic.file)URL.revokeObjectURL(pic.thumb)
          render()
        })
      })
    }
    file.onchange=()=>{
      for(const f of file.files)pictures.push({file:f,thumb:URL.createObjectURL(f)})
      primary??=pictures[0]
      file.value=''
      render()
    }
    modal.addEventListener('close',()=>{
      for(const pic of pictures)if(pic.file)URL.revokeObjectURL(pic.thumb)
    },{once:true})
    render()
    return async message=>{
      const pending=pictures.filter(pic=>pic.file)
      for(const [i,pic] of pending.entries()){
        message.textContent='Preparing photo '+(i+1)+' of '+pending.length+'…'
        const result=await upload(pic.file)
        URL.revokeObjectURL(pic.thumb)
        delete pic.file
        Object.assign(pic,result)
      }
      day.image=pictures[0]?.image
      day.thumb=pictures[0]?.thumb
      day.extras=pictures.slice(1).map(pic=>pic.image)
      day.extraThumbs=pictures.slice(1).map(pic=>pic.thumb)
      day.previewIndex=Math.max(0,pictures.indexOf(primary))
      if(cover){
        trip.previewDay=day.id
        trip.previewIndex=pictures.indexOf(cover)
      }else if(trip.previewDay===day.id){
        delete trip.previewDay
        delete trip.previewIndex
      }
    }
  }
  function edit(key,index=-1,date='',list=data[key],trip){
    const label=trip?.stops?'stop':names[key]
    const degree=key==='education',pdf=key==='resume',photo=key==='photos',event=key==='events'
    const old=!pdf&&list[index],item=old?{...old}:{id:crypto.randomUUID()}
    if(!modal.hidden)modal.close()
    const form=el(modal,'form')
    const head=el(form,'div','','cms-row')
    el(head,'h2',(pdf?'Replace ':old?'Edit ':'Add ')+label)
    button(head,'×',()=>modal.close())
    function field(label,name,type='text',required=false,choices){
      const wrap=el(form,'label',label)
      const input=el(wrap,choices?'select':type==='area'?'textarea':'input')
      if(choices)for(const [value,text] of choices)input.add(new Option(text,value))
      else if(type!=='area')input.type=type
      input.name=name;input.required=required
      if(type!=='file')input.value=item[name]??(choices?choices[0][0]:'')
      return input
    }
    const direct=old&&!photo&&!event
    if(direct)head.querySelector('h2').textContent=label[0].toUpperCase()+label.slice(1)+' settings'
    if(photo&&old){
      const thumb=el(form,'img','','editing-photo')
      thumb.src=item.thumb||item.image||$('.gallery [data-photo="'+index+'"] img')?.src
    }
    if(!pdf&&!direct)field(degree?'Degree or credential':photo?'Photo title':'Title','title','text',true)
    if(event||key==='journal'||key==='days'){
      const d=field('Date','date','date',true)
      if(date&&!old)d.value=date
      if(key==='days'){
        const end=field('End date (optional)','endDate','date')
        d.oninput=()=>end.min=d.value
        d.oninput()
      }
      if(event){
        const privacy=field('Visibility','visibility','text',true,[['public','Public'],['private','Private']])
        privacy.value=old?.visibility||(old||!privateReady?'public':'private')
        privacy.options[1].disabled=!privateReady
        const info=el(form,'small')
        function explain(){
          info.textContent=!privateReady?'Public only. Sign in online with access to website-private for private events.':
            privacy.value==='public'?'Anyone can see this event after publishing.':
            old&&old.visibility!=='private'?'Removed from the live calendar after publishing. Past public commits remain accessible.':'Only visible in the signed-in editor. Stored in your private GitHub repository.'
        }
        explain();privacy.onchange=explain
        d.min='2027-01-01';d.max='2027-12-31'
        const end=field('Through (optional)','endDate','date')
        const startTime=field('Start time (blank for all day)','startTime','time')
        const endTime=field('End time (optional)','endTime','time')
        function validate(){
          end.min=d.value||d.min
          const sameDay=!end.value||end.value===d.value
          endTime.setCustomValidity(!endTime.value?'':!startTime.value?'Choose a start time first.':sameDay&&endTime.value<=startTime.value?'Choose a later end time.':'')
        }
        for(const control of [d,end,startTime,endTime])control.oninput=validate
        validate()
        const group=field('Calendar','category','text',true,calendarGroups.map(([name])=>[name,name]))
        function swatch(){group.style.borderLeft='8px solid '+calendarGroups[group.selectedIndex][1]}
        swatch();group.onchange=swatch
        field('Location (optional)','location')
      }
    }
    const outingFields=[]
    if(degree){
      if(!direct)field('School or institution','school','text',true)
      el(form,'small','Published credentials are public. Redact student IDs, signatures and verification codes before uploading.')
    }else if(photo){
      field('Category','category','text',true,['Landscape','Street','Travel','Portrait'].map(s=>[s,s]))
      field('Caption or camera settings','caption')
      field('Related trip','trip','text',false,[['','None'],...data.trips.map(t=>[t.id,t.title])])
    }else if(!pdf){
      if(!event&&!direct)field('Short preview','summary')
      if(key==='days'&&trip?.phases){
        if(!direct)field('Accommodations','accommodations','area')
        field('Arrival mode','mode')
        field('Estimated travel time','duration')
        field('Travel time assumptions','durationNote')
        field('Travel to this stop','arrival','area')
        field('Transport link label','operator')
        field('Transport link','routeUrl','url')
        if(!direct)field('Getting around','transportation','area')
        if(!direct)field('Things to do','body','area')
        function addOuting(t={}){
          const box=el(form,'fieldset')
          el(box,'legend','Day trip')
          const inputs={}
          for(const [name,label,type] of [['title','Destination','text'],['date','Date','date'],['status','Timing or flexibility','text'],['notes','Travel and return notes','area'],['url','Planning link','url']]){
            const input=field(label,'outing-'+outingFields.length+'-'+name,type,name==='title')
            box.append(input.parentElement)
            input.value=t[name]||''
            input.removeAttribute('name')
            inputs[name]=input
          }
          button(box,'Remove day trip',()=>box.remove())
          outingFields.push({box,inputs})
          return box
        }
        if(!direct)for(const t of item.outings||[])addOuting(t)
        if(!direct){const more=button(form,'+ Add day trip',()=>more.before(addOuting()))}
      }else if(!direct)field(event?'Details':'Full text','body','area')
      if(!direct&&['personal','professional'].includes(key))field('Skills or tools','tags')
    }
    let file,savePhotos
    if(key==='days'){
      const photos=el(form,'div','','media-controls')
      savePhotos=dayPhotos(photos,item,trip)
      if(old)head.after(photos)
    }
    else if(!event){
      file=field(degree?'Credential photo':pdf?'PDF file':'Drop a photo here or choose a file','media','file',pdf||photo&&!old)
      file.accept=pdf?'application/pdf':'image/jpeg,image/png,image/webp'
      if(item.image&&!photo)button(form,degree?'Remove diploma':'Remove picture',e=>{
        delete item.darkImage;delete item.extras;delete item.image;delete item.thumb;delete item.diplomaPDF;e.target.textContent=degree?'Diploma removed':'Picture removed'
      })
    }
    const message=el(form,'small',window.localEditor?'Apply to preview, then save changes on this Mac.':'Apply to your draft. Publish before leaving this tab.')
    const row=el(form,'div','','cms-row')
    if(old||pdf&&data.resume)button(row,pdf?'Restore placeholder':'Delete',()=>{
      if(!confirm('Remove this '+label+' from the website?'))return
      if(trip&&trip.previewDay===item.id){delete trip.previewDay;delete trip.previewIndex}
      if(pdf)data.resume=''
      else list.splice(index,1)
      apply()
    })
    if(old&&key!=='days')for(const [offset,label] of [[-1,'Move up'],[1,'Move down']]){
      if(list[index+offset]&&!event)button(row,label,()=>{
        list.splice(index,1);list.splice(index+offset,0,old);apply()
      })
    }
    const submit=el(row,'button','Apply','cms accent')
    form.onsubmit=async e=>{
      e.preventDefault()
      const fields=new FormData(form);fields.delete('media')
      if(event&&old?.visibility==='private'&&fields.get('visibility')==='public'&&!confirm('Make this private event public on your next publish?'))return
      if(direct)for(const k of ['title','summary','body','accommodations','transportation','tags','school','links','outings'])if(k in old)item[k]=old[k]
      Object.assign(item,Object.fromEntries(fields))
      if(outingFields.length)item.outings=outingFields.filter(o=>o.box.isConnected).map(o=>Object.fromEntries(Object.entries(o.inputs).map(([name,input])=>[name,input.value.trim()])))
      const selected=file?.files[0]
      try{
        form.inert=true
        message.textContent='Preparing preview…'
        if(savePhotos)await savePhotos(message)
        if(selected){
          if(key==='trips'){delete item.previewDay;delete item.previewIndex}
          if(pdf!==(selected.type==='application/pdf'))throw Error('Choose the correct file type.')
          const result=await upload(selected)
          if(pdf)data.resume=result
          else {delete item.extras;delete item.darkImage;Object.assign(item,result)}
        }
        if(!pdf){
          item.sample=false
          if(old)list[index]=item
          else list.unshift(item)
          if(key==='days')list.sort((a,b)=>a.date.localeCompare(b.date))
        }
        apply()
      }catch(err){message.textContent=err.message;form.inert=false}
    }
    const target=trigger||document.activeElement
    const section=$('main section:not([hidden])')
    const anchor=target.closest('.edit-tools,.degree-open,.cms,.gallery button')
    if(event)$('#timeline .year-grid').before(modal)
    else if(photo)$('#photography .gallery').before(modal)
    else if(anchor&&section.contains(anchor))anchor.after(modal)
    else section.querySelector('h1').after(modal)
    modal.hidden=false
    modal.scrollIntoView({block:'start'})
    form.querySelector('input:not([type=file]),textarea,select')?.focus({preventScroll:true})
  }
  const icons={
    photo:'M3 4H21V20H3Z M3 17L9 11 13 15 16 12 21 17 M16 8a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
    link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
    pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Z M9 9a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    settings:'M3 6H8M12 6H21M3 18H12M16 18H21M8 4V8H12V4ZM12 16V20H16V16Z',
    plus:'M4 12H20M12 4V20',remove:'M6 6L18 18M6 18L18 6'
  }
  function tool(row,icon,label,run){
    const b=button(row,label,run)
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',icons[icon])
    svg.append(path)
    b.prepend(svg)
    return b
  }
  function input(row,record,key,label,type){
    const field=el(row,'input')
    field.type=type
    field.placeholder=label
    field.ariaLabel=label
    field.value=record[key]||''
    field.oninput=()=>{
      const url=field.value.trim()
      if(type==='url'&&url&&(!URL.canParse(url)||!/^https?:\/\//i.test(url))){
        field.setCustomValidity('Enter a full link starting with https:// or http://')
        return
      }
      field.setCustomValidity('')
      record[key]=field.value
      changed()
    }
    field.onblur=()=>field.reportValidity()
    return field
  }
  function links(parent,bar,post){
    parent.querySelector(':scope > .story-links')?.remove()
    const list=el(parent,'div','','edit-list')
    bar.after(list)
    function render(link){
      const row=el(list,'div','','edit-link')
      const title=input(row,link,'title','Link text','text')
      input(row,link,'url','https://…','url')
      tool(row,'remove','Remove',()=>{
        post.links.splice(post.links.indexOf(link),1)
        row.remove();changed()
      })
      return title
    }
    post.links?.forEach(render)
    tool(bar,'link','Link',()=>{
      const link={}
      ;(post.links??=[]).push(link)
      render(link).focus()
    })
  }
  function story(entry,post,key,settings,trip){
    const body=entry.querySelector('.project-body')
    inline(entry.querySelector('.project-title'),'title',post)
    inline(entry.querySelector('.trip-preview,.project-description'),'summary',post)
    const plan=body.querySelector('.stop-plan')
    if(plan)plan.querySelectorAll('p').forEach((p,i)=>inline(p,['accommodations','transportation','body'][i],post))
    else inline(body.querySelector(':scope > p'),'body',post)
    if(['professional','personal'].includes(key))inline(body.querySelector('small')||el(body,'small'),'tags',post)
    const bar=el(body,'div','','cms-row edit-tools')
    tool(bar,'photo',key==='days'?'Photos':'Photo',settings)
    tool(bar,'settings','Settings',()=>{settings();const control=modal.querySelector('[name=date]')||modal.querySelector('.cms-row:last-child');control?.scrollIntoView({block:'center'})})
    links(body,bar,post)
    if(key!=='days')return
    body.querySelector('.outings')?.remove()
    const list=el(body,'div','','edit-list')
    function outing(t){
      const box=el(list,'div','','edit-outing')
      el(box,'small','Day trip')
      const name=el(box,'strong')
      inline(name,'title',t)
      input(box,t,'date','Day trip date','date')
      inline(el(box,'span'),'status',t)
      inline(el(box,'p'),'notes',t)
      input(box,t,'url','Planning link (https://…)','url')
      tool(box,'remove','Remove day trip',()=>{
        if(!confirm('Remove this day trip?'))return
        post.outings.splice(post.outings.indexOf(t),1)
        box.remove();changed()
      })
      return name
    }
    post.outings?.forEach(outing)
    tool(bar,'pin','Day trip',()=>{
      const t={title:'',notes:'',status:'',date:'',url:''}
      ;(post.outings??=[]).push(t)
      outing(t).focus()
    })
  }
  for(const [key,selector] of Object.entries({journal:'.journal',trips:'.trips',professional:'#professional',personal:'#personal'})){
    const parent=$(selector)
    const add=tool(parent,'plus','Add '+names[key],()=>edit(key))
    parent.prepend(add)
    parent.querySelectorAll('details').forEach((entry,i)=>{
      story(entry,data[key][i],key,()=>edit(key,i))
    })
  }
  document.querySelectorAll('.trip-detail').forEach((panel,i)=>{
    const trip=data.trips[i]
    const card=document.querySelectorAll('#travel>.trips article')[i]
    const original=card.querySelector('a')
    const url=original.getAttribute('href')
    const anchor=el(card,'div','','editable-trip')
    anchor.append(...original.childNodes)
    original.remove()
    const open=el(anchor,'a','Open →','edit-open')
    open.href=url
    anchor.querySelector('.project-toggle').remove()
    inline(anchor.querySelector('.project-title'),'title',trip)
    inline(anchor.querySelector('.trip-preview'),'summary',trip)
    inline(panel.querySelector('h1'),'title',trip)
    const intro=panel.querySelector(':scope > p')||el(panel,'p')
    panel.querySelector('h1').after(intro)
    inline(intro,'body',trip)
    const controls=el(panel,'div','','cms-row edit-tools')
    intro.after(controls)
    links(panel,controls,trip)
    tool(controls,'photo','Cover & settings',()=>edit('trips',i))
    tool(controls,'plus',trip.stops?'Add stop':'Add day',()=>edit('days',-1,'',trip.days??=[],trip))
    panel.querySelectorAll('details').forEach((entry,j)=>{
      const index=trip.days.findIndex(day=>day.id===entry.dataset.dayId)
      const n=index<0?j:index
      story(entry,trip.days[n],'days',()=>edit('days',n,'',trip.days,trip),trip)
    })
  })
  const resume=button($('#resume'),'Replace résumé PDF',()=>edit('resume'))
  $('#resume').prepend(resume)
  const addPhoto=tool($('#photography'),'photo','Add photograph',()=>edit('photos'))
  $('.filters').before(addPhoto)
  $('.gallery').addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    e.stopPropagation()
    edit('photos',Number(b.dataset.photo))
  },true)
  const education=$('#education')
  education.prepend(tool(education,'plus','Add education',()=>edit('education')))
  education.querySelectorAll('.degree-open').forEach((tile,i)=>{
    const caption=tile.closest('figure').querySelector('figcaption')
    inline(caption.querySelector('.project-title'),'title',data.education[i])
    inline(caption.querySelector('.project-description'),'school',data.education[i])
    tile.disabled=false
    tile.onclick=()=>edit('education',i)
    el(tile,'span',data.education[i].image?'Edit photo':'+ Upload photo')
  })
  calendarEditor((index,date)=>edit('events',index,date),inline)
}
