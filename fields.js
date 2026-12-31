function editingFields({privateReady=false,data,el,button,apply,send,changed}){
  const $=s=>document.querySelector(s)
  const mirrors=new WeakMap()
  const hints={deskNotes:'Optional note below the desk',description:'Add a note',resumeNotes:'Add a note below your Resume',engineeringIntro:'Introduce your engineering work',calendarIntro:'Add a calendar introduction',photoIntro:'Introduce your portfolio',travelIntro:'Introduce your trips',bio:'Write about yourself',contact:'Add your public contact details',title:'Title',summary:'Short preview',body:'Write here',tags:'Skills or tools',school:'School',notes:'Notes',status:'Timing',accommodations:'Where to stay',transportation:'Getting around'}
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
  const names={education:'education entry',photos:'photograph',trips:'trip',days:'day',events:'event',journal:'journal entry',personal:'personal project',professional:'professional project',resume:'Resume'}
  const mobilePhotos=matchMedia('(pointer: coarse), (max-width: 800px)').matches
  async function encodePhoto(file,thumbnail=true){
    if(file.size>=40*1024*1024)throw Error('Choose a file smaller than 40 MB.')
    const fromCanvas=file instanceof HTMLCanvasElement
    const bitmap=fromCanvas?file:await createImageBitmap(file)
    const ratio=bitmap.width/bitmap.height
    const longest=Math.max(bitmap.width,bitmap.height)
    async function jpeg(limit,quality){
      const scale=Math.min(1,limit/longest)
      const canvas=document.createElement('canvas')
      try{
        canvas.width=Math.max(1,Math.round(bitmap.width*scale))
        canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        const ctx=canvas.getContext('2d')
        if(!ctx)throw Error('Not enough memory. Try a smaller photo.')
        ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
        if(!blob)throw Error('Unable to resize this picture.')
        return blob
      }finally{canvas.width=canvas.height=0}
    }
    try{
      const image=await jpeg(mobilePhotos?2560:longest,mobilePhotos ? .90 : .95)
      const thumb=thumbnail&&longest>900?await jpeg(900,.84):image
      return {ratio,image,thumb}
    }finally{if(!fromCanvas)bitmap.close()}
  }
  async function sendPhoto(photo){
    const image=await send('upload',photo.image)
    const thumb=photo.thumb===photo.image?image:await send('upload',photo.thumb)
    return {image,thumb,ratio:photo.ratio}
  }
  async function upload(file,thumbnail=true){
    if(file.type==='application/pdf')return send('upload',file)
    return sendPhoto(await encodePhoto(file,thumbnail))
  }
  function replacePicture(target,pic){
    delete target.thumb
    delete target.original
    delete target.crop
    Object.assign(target,pic)
  }
  function photoControls(row,pic,commit=apply,resize=true){
    if(!pic?.image)return
    if(resize)button(row,'Resize & align',()=>adjustPhoto(pic,commit,false))
    button(row,'Crop',()=>adjustPhoto(pic,commit,true))
  }
  function adjustPhoto(pic,commit,cropping){
    const dialog=el(document.body,'dialog','','photo-adjust')
    const source=pic.original||pic
    const title=el(dialog,'h2',cropping?'Crop photo':'Resize & align')
    dialog.setAttribute('aria-label',title.textContent)
    el(dialog,'p',cropping?'Drag the corners to trim edges. Drag inside to move the crop.':'Choose a width and alignment. At full width, alignment is visible only if there’s space beside the photo.')
    if(cropping)el(dialog,'small','Reset restores the original. Publishing also makes the original file public.')
    const stage=el(dialog,'div','','adjust-stage')
    const frame=el(stage,'div','','adjust-frame')
    const img=el(frame,'img')
    img.draggable=false
    img.alt='Photo preview'
    const status=el(dialog,'output')
    const controls=el(dialog,'div','','adjust-controls')
    const actions=el(dialog,'div','','adjust-actions')
    let width=pic.pageWidth||100,align=pic.pageAlign||'center'
    const full=[0,0,1,1], rect=[...(pic.crop||full)]
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
    let draw,reset
    if(!cropping){
      const range=el(controls,'input')
      const group=el(dialog,'div','','photo-alignment')
      actions.before(group)
      group.setAttribute('role','group')
      group.setAttribute('aria-label','Photo alignment')
      const options=['left','center','right'].map(value=>{
        const choice=button(group,value[0].toUpperCase()+value.slice(1),()=>{align=value;draw()})
        choice.value=value
        return choice
      })
      range.type='range';range.min=10;range.max=100;range.value=width
      range.ariaLabel='Page width in percent'
      draw=()=>{
        range.value=width
        frame.style.width=width+'%'
        frame.style.justifySelf=align
        img.style.objectPosition=align
        options.forEach(choice=>choice.setAttribute('aria-pressed',String(choice.value===align)))
        status.textContent=width+'% of available width'
      }
      range.oninput=()=>{width=Number(range.value);draw()}
      reset=()=>{width=100;align='center';draw()}
    }else{
      const box=el(frame,'div','','crop-box')
      for(const corner of ['lt','rt','lb','rb']){
        const handle=el(box,'span','','crop-grip '+corner)
        handle.dataset.corner=corner
      }
      const inputs=['Left','Top','Right','Bottom'].map((name,i)=>{
        const label=el(controls,'label',name+' %')
        const input=el(label,'input')
        input.type='number';input.min=0;input.max=98;input.step=0.01
        input.oninput=()=>{
          if(input.value==='')return
          setEdge(i,i<2?input.value/100:1-input.value/100)
          draw(input)
        }
        input.onchange=()=>draw()
        return input
      })
      function setEdge(i,v){
        rect[i]=i<2?clamp(v,0,rect[i+2]-.02):clamp(v,rect[i-2]+.02,1)
      }
      draw=active=>{
        const [l,t,r,b]=rect
        box.style.inset=[t,1-r,1-b,l].map(v=>v*100+'%').join(' ')
        inputs.forEach((input,i)=>{if(active!==input)input.value=+(100*(i<2?rect[i]:1-rect[i])).toFixed(2)})
        status.textContent=Math.max(1,Math.round((r-l)*img.naturalWidth))+' × '+Math.max(1,Math.round((b-t)*img.naturalHeight))+' px'
      }
      box.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return
        e.preventDefault()
        const corner=e.target.dataset.corner
        const bounds=frame.getBoundingClientRect(),[l,t,r,b]=rect
        box.setPointerCapture(e.pointerId)
        box.onpointermove=event=>{
          if(event.pointerId!==e.pointerId)return
          const dx=(event.clientX-e.clientX)/bounds.width,dy=(event.clientY-e.clientY)/bounds.height
          if(corner){
            if(corner[0]==='l')setEdge(0,l+dx);else setEdge(2,r+dx)
            if(corner[1]==='t')setEdge(1,t+dy);else setEdge(3,b+dy)
          }else{
            const x=clamp(dx,-l,1-r),y=clamp(dy,-t,1-b)
            rect.splice(0,4,l+x,t+y,r+x,b+y)
          }
          draw()
        }
        box.onlostpointercapture=()=>{box.onpointermove=null}
      }
      reset=()=>{rect.splice(0,4,...full);draw()}
    }
    button(actions,'Reset',reset)
    button(actions,'Cancel',()=>dialog.close())
    async function cropImage(image,thumbnail=true){
      const [l,t,r,b]=rect,w=image.naturalWidth,h=image.naturalHeight
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round((r-l)*w))
      canvas.height=Math.max(1,Math.round((b-t)*h))
      canvas.getContext('2d').drawImage(image,l*w,t*h,(r-l)*w,(b-t)*h,0,0,canvas.width,canvas.height)
      return upload(canvas,thumbnail)
    }
    const done=button(actions,'Apply',async()=>{
      dialog.inert=true
      try{
        if(!cropping)Object.assign(pic,{pageWidth:width,pageAlign:align})
        else if(rect.every((v,i)=>v===full[i])){
          if(pic.original)replacePicture(pic,pic.original)
        }else if(!pic.crop||rect.some((v,i)=>v!==pic.crop[i])){
          status.textContent='Preparing crop…'
          const result=await cropImage(img)
          if(source.darkImage){
            const dark=new Image()
            dark.src=source.darkImage
            await dark.decode()
            result.darkImage=(await cropImage(dark,false)).image
          }
          pic.original={image:source.image,thumb:source.thumb,darkImage:source.darkImage,ratio:source.ratio||img.naturalWidth/img.naturalHeight}
          pic.crop=rect
          Object.assign(pic,result)
        }
        dialog.close()
        commit()
      }catch(err){status.textContent=err.message}
      finally{dialog.inert=false}
    },'accent')
    done.disabled=true
    img.onload=()=>{
      if(cropping)frame.style.setProperty('--ratio',img.naturalWidth/img.naturalHeight)
      draw();done.disabled=false
    }
    img.onerror=()=>{status.textContent='Photo unavailable. Check the image and try again.'}
    img.src=cropping?source.image:pic.thumb||pic.image
    dialog.oncancel=e=>{if(dialog.inert)e.preventDefault()}
    dialog.onclose=()=>dialog.remove()
    dialog.showModal()
  }

  function dayPicture(post,i){
    return i?{...post.extraFrames?.[i-1],image:post.extras[i-1],thumb:post.extraThumbs?.[i-1]}:post
  }
  function frameData({original,crop,pageWidth,pageAlign,ratio}={}){
    return {original,crop,pageWidth,pageAlign,ratio}
  }
  function dayPhotos(form,day,trip){
    const pictures=[day.image,...(day.extras||[])].filter(Boolean).map((image,i)=>({
      ...frameData(dayPicture(day,i)),image,thumb:(i?day.extraThumbs?.[i-1]:day.thumb)||image
    }))
    let primary=pictures[day.previewIndex||0]
    let cover=trip.previewDay===day.id?pictures[trip.previewIndex||0]:null
    const file=el(form,'input')
    file.type='file'
    file.multiple=true
    file.accept='image/jpeg,image/png,image/webp'
    file.ariaLabel='Add photos'
    file.hidden=true
    let selected=primary
    const add=tool(form,'plus','Add photos',()=>file.click())
    const grid=el(form,'div','','photo-strip')
    const actions=el(form,'div','','photo-actions')
    const label=trip.stops?'Stop':'Day'
    function render(){
      grid.replaceChildren()
      actions.replaceChildren()
      pictures.forEach((pic,i)=>{
        const tile=el(grid,'button')
        tile.type='button'
        tile.setAttribute('aria-pressed',String(selected===pic))
        const img=el(tile,'img')
        img.src=pic.thumb
        img.alt=pic.name||'Photo '+(i+1)
        const badges=[primary===pic&&label,cover===pic&&'Trip'].filter(Boolean)
        if(badges.length)el(tile,'span',badges.join(' + '))
        tile.onclick=()=>{selected=pic;render();grid.children[i].focus({preventScroll:true})}
      })
      if(!selected){
        el(actions,'small','Choose one or more photos from your device.')
        return
      }
      function choice(title,active,select){
        const b=button(actions,active?'✓ '+title:title,()=>{select();render()},active?'accent':'')
        b.setAttribute('aria-pressed',String(active))
      }
      choice(label+' preview',selected===primary,()=>primary=selected)
      choice('Trip preview',selected===cover,()=>cover=selected)
      button(actions,'Remove',()=>{
        const i=pictures.indexOf(selected)
        pictures.splice(i,1)
        if(primary===selected)primary=pictures[0]
        if(cover===selected)cover=pictures[0]
        if(selected.pending)URL.revokeObjectURL(selected.thumb)
        selected=pictures[Math.min(i,pictures.length-1)]
        render()
      })
    }
    const progress=el(form,'small')
    progress.role='status'
    file.onchange=async()=>{
      const files=Array.from(file.files)
      file.value=''
      const start=pictures.length
      file.form.inert=true
      let failed=0
      try{
        for(const [i,f] of files.entries()){
          progress.textContent='Preparing photo '+(i+1)+' of '+files.length+'…'
          try{
            const pending=await encodePhoto(f)
            if(!form.isConnected)return
            pictures.push({pending,name:f.name,thumb:URL.createObjectURL(pending.thumb)})
          }catch(error){failed++;progress.title=error.message}
          if(!form.isConnected)return
        }
        primary??=pictures[0]
        selected=pictures[start]||selected
        progress.textContent=failed?failed+' photo(s) skipped. Try a smaller JPEG.':''
        render()
      }finally{if(file.form)file.form.inert=false}
    }
    modal.addEventListener('close',()=>{
      for(const pic of pictures)if(pic.pending)URL.revokeObjectURL(pic.thumb)
    },{once:true})
    render()
    return async message=>{
      const pending=pictures.filter(pic=>pic.pending)
      for(const [i,pic] of pending.entries()){
        message.textContent='Preparing photo '+(i+1)+' of '+pending.length+'…'
        const result=await sendPhoto(pic.pending)
        URL.revokeObjectURL(pic.thumb)
        delete pic.pending
        Object.assign(pic,result)
      }
      Object.assign(day,frameData(pictures[0]))
      day.extraFrames=pictures.slice(1).map(frameData)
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
  function pickPhotos(target,commit,multiple=false){
    const picker=document.createElement('input')
    picker.type='file'
    picker.accept='image/jpeg,image/png,image/webp'
    picker.multiple=multiple
    picker.onchange=async()=>{
      if(!picker.files.length)return
      const status=el(document.body,'div','Adding photos…','photo-progress')
      status.role='status'
      const results=[]
      document.body.inert=true
      try{
        const skipped=[]
        let count=0
        for(const file of picker.files){
          status.textContent='Preparing photo '+(++count)+' of '+picker.files.length+'…'
          try{
            if(!file.type.startsWith('image/'))throw Error('Choose a photo.')
            results.push(await upload(file))
          }catch(error){
            skipped.push(file.name+': '+error.message)
          }
        }
        if(skipped.length)alert('Skipped '+skipped.length+' file(s).\n'+skipped.slice(0,3).join('\n'))
        if(results.length)commit(results)
      }catch(error){
        status.textContent=error.message
        setTimeout(()=>status.remove(),4500)
        return
      }finally{document.body.inert=false}
      status.remove()
    }
    picker.click()
  }
  function replaceOnClick(node,commit){
    node.classList.add('replace-photo')
    node.title='Choose a new photo'
    node.setAttribute('aria-label',node.title)
    node.tabIndex=0
    node.setAttribute('role','button')
    node.onclick=e=>{
      e.preventDefault()
      e.stopPropagation()
      pickPhotos(node,([pic])=>commit(pic))
    }
    node.onkeydown=e=>{
      if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();node.click()}
    }
  }
  function previewEditor(container,post){
    const node=container.querySelector('.trip-photo,.project-photo')
    if(!node)return
    const initial=node.cloneNode(true)
    const custom=!!post.previewPhoto
    function show(pic){
      post.previewPhoto={image:pic.image,thumb:pic.thumb}
      node.classList.remove('flag-grid','country-flag')
      node.replaceChildren()
      const img=el(node,'img')
      img.src=pic.thumb||pic.image
      img.alt=''
      crop.hidden=reset.hidden=false
      changed()
    }
    const reset=button(node.parentElement,'×',e=>{
      e.stopPropagation();e.preventDefault()
      delete post.previewPhoto
      if(custom)return apply()
      node.className=initial.className+' replace-photo'
      node.replaceChildren(...initial.cloneNode(true).childNodes)
      crop.hidden=reset.hidden=true
      changed()
    },'reset-preview')
    reset.title='Restore original preview'
    reset.ariaLabel=reset.title
    reset.hidden=!custom
    const frame=document.createElement('span')
    frame.className='preview-frame'
    node.before(frame)
    frame.append(node,reset)
    const crop=button(frame,'Crop',e=>{
      e.preventDefault();e.stopPropagation()
      adjustPhoto(post.previewPhoto,apply,true)
    },'crop-preview')
    crop.hidden=!custom
    replaceOnClick(node,show)
    return show
  }
  function photoText(node,record,key,preview,cover){
    const block=document.createElement('div')
    block.className='photo-text'
    node.replaceWith(block)
    const label=hints[key]||key
    function paint(){
      block.replaceChildren()
      const images=(record.inserts||[]).filter(p=>p.field===key).sort((a,b)=>a.offset-b.offset)
      let start=0
      for(let i=0;i<=images.length;i++){
        const next=images[i]
        const part=el(block,'p',(record[key]||'').slice(start,next?.offset),'writable')
        part.dataset.hint=images.length?'Continue writing…':label
        part.contentEditable='plaintext-only'
        part.role='textbox'
        part.ariaLabel=label
        part.oninput=()=>{
          const offset=i?images[i-1].offset:0
          const text=record[key]||''
          const end=next?.offset??text.length
          const value=part.innerText.replace(/\n$/,'')
          record[key]=text.slice(0,offset)+value+text.slice(end)
          for(const pic of images.slice(i))pic.offset+=offset+value.length-end
          changed()
        }
        let caret
        function remember(){
          const sel=getSelection()
          if(!sel.rangeCount||!part.contains(sel.focusNode))return
          const range=document.createRange()
          range.selectNodeContents(part)
          range.setEnd(sel.focusNode,sel.focusOffset)
          const prefix=range.cloneContents()
          const mirror=document.createElement('div')
          mirror.style.cssText='position:absolute;left:-10000px;white-space:pre-wrap'
          mirror.append(prefix,'|')
          document.body.append(mirror)
          caret=mirror.innerText.length-1
          mirror.remove()
        }
        part.onkeyup=part.onpointerup=part.onblur=remember
        const insert=tool(block,'photo','Add photo',()=>{
          const offset=i?images[i-1].offset:0
          const end=next?.offset??(record[key]||'').length
          const at=Math.min(end,offset+(caret??end))
          pickPhotos(insert,pics=>{
            const list=record.inserts??=[]
            list.splice(next?list.indexOf(next):list.length,0,...pics.map(pic=>({...pic,field:key,offset:at})))
            changed();paint()
          },true)
        })
        insert.classList.add('insert-photo')
        if(!next)break
        start=next.offset
        const box=el(block,'div','','editable-image')
        const image=el(box,'img')
        pagePhotoSize(image,next)
        image.loading='lazy'
        image.src=next.thumb||next.image
        image.alt=''
        replaceOnClick(image,pic=>{
          replacePicture(next,pic)
          image.src=pic.thumb
          changed()
        })
        imageActions(box,()=>next,preview,cover,()=>{
          record.inserts.splice(record.inserts.indexOf(next),1)
          changed();paint()
        },()=>{changed();paint()})
      }
    }
    paint()
  }
  function imageActions(box,get,preview,cover,remove,commit=apply){
    const row=el(box,'div','','image-actions')
    photoControls(row,get(),commit)
    if(preview)button(row,'Use as preview',()=>preview(get()))
    if(cover)button(row,'Trip cover',()=>cover(get()))
    button(row,'Remove',remove)
  }
  function originalPhotos(body,post,trip,preview,cover){
    const grid=body.querySelector('.day-gallery')
    const nodes=grid?[...grid.children]:[...body.querySelectorAll(':scope > img,:scope > .project-shots')]
    nodes.forEach((node,i)=>{
      const box=document.createElement('div')
      box.className='editable-image'
      node.before(box)
      box.append(node)
      const current=dayPicture(post,i)
      const get=()=>current
      replaceOnClick(node,pic=>{
        if(!i){delete post.darkImage;replacePicture(post,pic)}
        else{
          if(post.extraFrames)post.extraFrames[i-1]={}
          post.extraThumbs??=[...post.extras]
          post.extras[i-1]=pic.image
          post.extraThumbs[i-1]=pic.thumb
        }
        apply()
      })
      imageActions(box,get,preview,cover,()=>{
        const photos=[post.image,...(post.extras||[])]
        const thumbs=photos.map((src,j)=>(j?post.extraThumbs?.[j-1]:post.thumb)||src)
        const frames=photos.map((_,j)=>frameData(dayPicture(post,j)))
        frames.splice(i,1)
        Object.assign(post,frameData(frames.shift()))
        if(trip)post.extraFrames=frames
        photos.splice(i,1);thumbs.splice(i,1)
        const adjust=n=>n>i?n-1:n===i?0:n||0
        delete post.darkImage
        post.image=photos.shift()
        post.thumb=thumbs.shift()
        if(trip){
          post.extras=photos;post.extraThumbs=thumbs
          post.previewIndex=adjust(post.previewIndex)
          if(trip.previewDay===post.id){
            trip.previewIndex=adjust(trip.previewIndex)
            if(!post.image)delete trip.previewDay
          }
        }
        apply()
      },()=>{
        if(i){
          post.extraFrames??=[]
          post.extraFrames[i-1]=frameData(current)
          post.extraThumbs??=[...post.extras]
          post.extras[i-1]=current.image
          post.extraThumbs[i-1]=current.thumb||current.image
        }
        apply()
      })
    })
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
        privacy.options[1].disabled=!privateReady||!!item.inserts?.length
        if(item.inserts?.length)el(form,'small','Remove public event photos before switching to private. Past versions remain public in Git history.')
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
    let file,savePhotos,previewFile
    if(key==='days'&&!old){
      const photos=el(form,'div','','media-controls')
      savePhotos=dayPhotos(photos,item,trip)
      if(old)head.after(photos)
    }
    else if(!event&&(!direct||degree||key==='trips')){
      file=field(degree?'Credential photo':pdf?'PDF file':'Drop a photo here or choose a file','media','file',pdf||photo&&!old)
      file.accept=pdf?'application/pdf':'image/jpeg,image/png,image/webp'
      if(pdf&&!window.localEditor){
        previewFile=field('First page preview (optional image)','resumePage','file')
        previewFile.accept='image/jpeg,image/png,image/webp'
        el(form,'small','Without a preview image, only the PDF download will appear.')
      }
      if(item.image&&!photo)button(form,degree?'Remove diploma':'Remove picture',e=>{
        delete item.darkImage;delete item.extras;delete item.image;delete item.thumb;delete item.original;delete item.crop;delete item.diplomaPDF;e.target.textContent=degree?'Diploma removed':'Picture removed'
      })
    }
    if(photo){
      const details=el(form,'details','','photo-details')
      el(details,'summary','Caption & related trip')
      for(const name of ['caption','trip'])details.append(form.elements[name].parentElement)
      const title=form.elements.title
      const thumb=form.querySelector('.editing-photo')||el(form,'img','','editing-photo')
      if(!old)thumb.hidden=true
      head.after(thumb,file.parentElement)
      let url
      file.onchange=()=>{
        const f=file.files[0]
        if(!f)return
        if(url)URL.revokeObjectURL(url)
        thumb.src=url=URL.createObjectURL(f)
        thumb.hidden=false
        if(!old&&!title.value)title.value=f.name.replace(/\.[^.]+$/,'')
      }
      modal.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url)},{once:true})
    }
    const message=el(form,'small',window.localEditor?'Apply to preview, then save changes on this Mac.':'Apply to your draft. Publish before leaving this tab.')
    const row=el(form,'div','','cms-row')
    if(old||pdf&&data.resume)button(row,pdf?'Restore placeholder':'Delete',()=>{
      if(!confirm('Remove this '+label+' from the website?'))return
      if(trip&&trip.previewDay===item.id){delete trip.previewDay;delete trip.previewIndex}
      if(pdf){data.resume='';delete data.resumePreview;delete data.resumeUpdated}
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
      if(direct)for(const k of ['description','inserts','previewPhoto','title','summary','body','accommodations','transportation','tags','school','links','outings'])if(k in old)item[k]=old[k]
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
          if(pdf&&window.localEditor){
            Object.assign(data,JSON.parse(await send('resume-upload',selected)))
          }else if(pdf){
            const page=previewFile.files[0]
            const preview=page?(await upload(page,false)).image:undefined
            data.resume=await upload(selected)
            data.resumePreview=preview
          }else{
            const result=await upload(selected)
            delete item.extras;delete item.darkImage;replacePicture(item,result)
          }
        }
        if(pdf&&selected)delete data.resumeUpdated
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
  function editArea(area,record,preview){
    area.replaceChildren()
    photoText(el(area,'p'),record,area.dataset.area,preview)
  }
  document.querySelectorAll('section > .photo-area,.about-intro > .photo-area,#resume > .photo-area').forEach(area=>editArea(area,data))
  function story(entry,post,key,settings,trip,cover){
    const body=entry.querySelector('.project-body')
    inline(entry.querySelector('.project-title'),'title',post)
    inline(entry.querySelector('.trip-preview,.project-description'),'summary',post)
    for(const wrap of body.querySelectorAll('.inserted-text'))wrap.replaceWith(document.createElement('p'))
    const preview=previewEditor(entry,post)
    originalPhotos(body,post,trip,preview,cover)
    const plan=body.querySelector('.stop-plan')
    if(plan)plan.querySelectorAll('p').forEach((p,i)=>photoText(p,post,['accommodations','transportation','body'][i],preview,cover))
    else photoText(body.querySelector(':scope > p'),post,'body',preview,cover)
    if(['professional','personal'].includes(key))inline(body.querySelector('small')||el(body,'small'),'tags',post)
    const bar=el(body,'div','','cms-row edit-tools')
    tool(bar,'settings','Settings',settings)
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
      photoText(el(box,'p'),t,'notes',preview,cover)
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
    const intro=panel.querySelector(':scope > .photo-area')
    const cover=previewEditor(anchor,trip)
    editArea(intro,trip,cover)
    const hero=panel.querySelector('.trip-cover')
    if(hero){
      replaceOnClick(hero,pic=>{replacePicture(trip,pic);apply()})
      const remove=button(panel,'Remove cover',()=>{delete trip.image;delete trip.thumb;delete trip.original;delete trip.crop;apply()})
      const tools=el(panel,'div','','image-actions')
      hero.after(tools)
      photoControls(tools,trip)
      tools.append(remove)
    }
    const controls=el(panel,'div','','cms-row edit-tools')
    intro.after(controls)
    links(panel,controls,trip)
    tool(controls,'settings','Trip settings',()=>edit('trips',i))
    tool(controls,'plus',trip.stops?'Add stop':'Add day',()=>edit('days',-1,'',trip.days??=[],trip))
    panel.querySelectorAll('details').forEach((entry,j)=>{
      const index=trip.days.findIndex(day=>day.id===entry.dataset.dayId)
      const n=index<0?j:index
      story(entry,trip.days[n],'days',()=>edit('days',n,'',trip.days,trip),trip,cover)
    })
  })
  const resume=button($('#resume'),'Replace Resume PDF',()=>edit('resume'))
  $('#resume').prepend(resume)
  const addPhoto=tool($('#photography'),'photo','Add photos',()=>pickPhotos(addPhoto,pics=>{
    const category=$('.filters [aria-pressed=true]')?.textContent
    data.photos.unshift(...pics.map(pic=>({...pic,id:crypto.randomUUID(),title:'Untitled',category:category&&category!=='All'?category:'',caption:'',sample:false})))
    apply()
  },true))
  $('.filters').before(addPhoto)
  for(const b of $('.gallery').querySelectorAll('[data-photo]')){
    b.title='Replace photo'
    const tile=document.createElement('div')
    tile.className='edit-photo-tile'
    b.before(tile)
    tile.append(b)
    const actions=el(tile,'div','','image-actions')
    photoControls(actions,data.photos[Number(b.dataset.photo)])
    button(actions,'Settings',()=>edit('photos',Number(b.dataset.photo)))
    button(actions,'Remove',()=>{
      if(!confirm('Remove this photograph from the portfolio?'))return
      data.photos.splice(Number(b.dataset.photo),1)
      apply()
    })
  }
  $('.gallery').addEventListener('click',e=>{
    const b=e.target.closest('button[data-photo]')
    if(!b)return
    e.stopPropagation()
    const i=Number(b.dataset.photo)
    pickPhotos(b,([pic])=>{replacePicture(data.photos[i],{...pic,sample:false});apply()})
  },true)
  const education=$('#education')
  education.prepend(tool(education,'plus','Add education',()=>edit('education')))
  education.querySelectorAll('.degree-open').forEach((tile,i)=>{
    const caption=tile.closest('figure').querySelector('figcaption')
    inline(caption.querySelector('.project-title'),'title',data.education[i])
    inline(caption.querySelector('.project-description'),'school',data.education[i])
    editArea(tile.closest('figure').querySelector('.photo-area'),data.education[i])
    photoControls(tile.parentElement,data.education[i])
    if(data.education[i].image)button(tile.parentElement,'Remove photo',()=>{
      delete data.education[i].original;delete data.education[i].crop
      delete data.education[i].image
      delete data.education[i].thumb
      delete data.education[i].ratio
      apply()
    })
    tile.disabled=false
    replaceOnClick(tile,pic=>{replacePicture(data.education[i],pic);apply()})
    tool(tile.parentElement,'settings','Settings',()=>edit('education',i))
    el(tile,'span',data.education[i].image?'Edit photo':'+ Upload photo')
  })
  calendarEditor((index,date)=>edit('events',index,date),(node,key,event)=>{
    if(key==='body'&&event.visibility!=='private')photoText(node,event,key)
    else inline(node,key,event)
  })
}
