"use client";
import {useEffect,useRef,useState} from "react";
import Shell from "./Shell";
import RichTextEditor from "./RichTextEditor";
import {contentCourses,contentCourse,contentModules,contentLessons,contentLesson,contentLessonMedia,courseStructure,createCourse,updateCourse,archiveCourse,createModule,createLesson,updateLesson,archiveModule,archiveLesson,reorderModules,reorderLessons,createVideoUpload,createCourseStudioVideoUpload,finalizeCourseStudioVideoUpload,createVideo,createResourceUpload,createResource} from "../lib/content";
import {teamMe} from "../lib/api";
import {publishStaffAssistantContext} from "../lib/staff-assistant-context";

const types=["video","article","text","practice","quiz","assignment","project","mixed"];
const providers=["supabase","cloudflare","mux","bunny","vimeo","youtube","external","other"];

export default function ContentManager(){
 const [me,setMe]=useState<any>();const [courses,setCourses]=useState<any[]>([]);const [newCourseOpen,setNewCourseOpen]=useState(false);const [newCourseTitle,setNewCourseTitle]=useState("");const [newCourseSlug,setNewCourseSlug]=useState("");const [course,setCourse]=useState("");const [courseData,setCourseData]=useState<any>(null);const [courseSummary,setCourseSummary]=useState<any>(null);const [courseTitle,setCourseTitle]=useState("");const [courseSlug,setCourseSlug]=useState("");const [courseDesc,setCourseDesc]=useState("");const [courseLevel,setCourseLevel]=useState("beginner");const [courseStatus,setCourseStatus]=useState("draft");const [mods,setMods]=useState<any[]>([]);const [mod,setMod]=useState("");const [lessons,setLessons]=useState<any[]>([]);const [lessonId,setLessonId]=useState("");const [lesson,setLesson]=useState<any>();const [media,setMedia]=useState<any>({videos:[],resources:[]});const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);
 const courseLoadId=useRef(0),moduleLoadId=useRef(0),lessonLoadId=useRef(0);
 const [newMod,setNewMod]=useState("");const [newLesson,setNewLesson]=useState("");const [title,setTitle]=useState("");const [desc,setDesc]=useState("");const [body,setBody]=useState("");const [type,setType]=useState("mixed");const [status,setStatus]=useState("draft");const [duration,setDuration]=useState("");
 const [video,setVideo]=useState<any>({provider:"youtube",title:"",external_video_id:"",storage_path:"",status:"ready",is_private:true});const [resource,setResource]=useState<any>({title:"",resource_type:"document",external_url:"",storage_path:""});
 const act=async(fn:()=>Promise<void>,msg:string)=>{setBusy(true);setError("");setNotice("");try{await fn();setNotice(msg)}catch(e:any){setError(e.message||"Operation failed")}finally{setBusy(false)}};
 const loadMods=async()=>{const requestId=++courseLoadId.current;const selectedCourse=course;const d=await courseStructure(selectedCourse);if(requestId!==courseLoadId.current||selectedCourse!==course)return;setCourseSummary(d);setCourseData(d.course||null);setCourseTitle(d.course?.title||"");setCourseSlug(d.course?.slug||"");setCourseDesc(d.course?.description||"");setCourseLevel(d.course?.level||"beginner");setCourseStatus(d.course?.status||"draft");const rows=d.modules||[];setMods(rows);if(!rows.some((x:any)=>String(x.id)===mod))setMod(rows[0]?String(rows[0].id):"")};
 const loadLessons=async(force=false)=>{const requestId=++moduleLoadId.current;const selectedModule=mod;if(!selectedModule){setLessons([]);setLessonId("");setLesson(undefined);setMedia({videos:[],resources:[]});return;}const cached=(courseSummary?.modules||[]).find((item:any)=>String(item.id)===selectedModule)?.lessons;if(!force&&Array.isArray(cached)){if(requestId!==moduleLoadId.current||selectedModule!==mod)return;setLessons(cached);if(!cached.some((x:any)=>String(x.id)===lessonId))setLessonId(cached[0]?String(cached[0].id):"");return;}const d=await contentLessons(selectedModule);if(requestId!==moduleLoadId.current||selectedModule!==mod)return;const rows=d.lessons||[];setLessons(rows);if(!rows.some((x:any)=>String(x.id)===lessonId))setLessonId(rows[0]?String(rows[0].id):"")};
 const loadLesson=async()=>{const requestId=++lessonLoadId.current;const selectedLesson=lessonId;if(!selectedLesson){setLesson(undefined);setMedia({videos:[],resources:[]});setTitle("");setDesc("");setBody("");setType("mixed");setStatus("draft");setDuration("");return;}const cached=(courseSummary?.modules||[]).flatMap((item:any)=>item.lessons||[]).find((item:any)=>String(item.id)===selectedLesson);const [l,m]=await Promise.all([cached?Promise.resolve({lesson:cached}):contentLesson(selectedLesson),contentLessonMedia(selectedLesson)]);if(requestId!==lessonLoadId.current||selectedLesson!==lessonId)return;const x=l.lesson;setLesson(x);setMedia(m);setTitle(x?.title||"");setDesc(x?.description||"");setBody(x?.content||"");setType(x?.lesson_type||"mixed");setStatus(x?.status||"draft");setDuration(x?.duration_minutes==null?"":String(x.duration_minutes))};
 useEffect(()=>{Promise.all([teamMe(),contentCourses()]).then(([a,b])=>{const rows=b.courses||[];setMe(a);setCourses(rows);const requested=typeof window!=="undefined"?new URLSearchParams(window.location.search).get("course"):null;const selected=rows.find((item:any)=>String(item.id)===String(requested))||rows[0];if(selected)setCourse(String(selected.id))}).catch(e=>setError(e.message||"Content workspace could not be loaded."))},[]);
 useEffect(()=>{
  let active=true;
  Promise.resolve().then(()=>{
   if(!active)return;
   if(course){
    setMods([]);setMod("");setLessons([]);setLessonId("");setLesson(undefined);setMedia({videos:[],resources:[]});setCourseSummary(null);setCourseData(null);
    courseStructure(course).then(value=>{if(!active)return;setCourseSummary(value);const x=value.course||null;setCourseData(x);setCourseTitle(x?.title||"");setCourseSlug(x?.slug||"");setCourseDesc(x?.description||"");setCourseLevel(x?.level||"beginner");setCourseStatus(x?.status||"draft");const rows=value.modules||[];setMods(rows);const first=rows[0];setMod(first?String(first.id):"");const firstLessons=first?.lessons||[];setLessons(firstLessons);setLessonId(firstLessons[0]?String(firstLessons[0].id):"")}).catch(e=>{if(active)setError(e.message)});
   }else{
    setCourseSummary(null);setCourseData(null);setMods([]);setMod("");setLessons([]);setLessonId("");setLesson(undefined);setMedia({videos:[],resources:[]});
   }
  });
  return()=>{active=false;courseLoadId.current++;moduleLoadId.current++;lessonLoadId.current++};
 },[course]);
 useEffect(()=>{if(mod)void Promise.resolve().then(()=>loadLessons()).catch(e=>setError(e.message));return()=>{moduleLoadId.current++}},[mod]);
 useEffect(()=>{void Promise.resolve().then(()=>loadLesson()).catch(e=>setError(e.message));return()=>{lessonLoadId.current++}},[lessonId]);
 useEffect(()=>{
  publishStaffAssistantContext("Lesson content",JSON.stringify({
   selected_course:courseData?{title:courseData.title,status:courseData.status,level:courseData.level,description:courseData.description||null}:null,
   course_summary:courseSummary?{module_count:courseSummary.module_count,lesson_count:courseSummary.lesson_count}:null,
   selected_module:(mods||[]).find((item:any)=>String(item.id)===String(mod))?{title:(mods||[]).find((item:any)=>String(item.id)===String(mod)).title}:null,
   selected_lesson:lesson?{title:lesson.title,description:lesson.description||null,content:String(lesson.content||"").slice(0,3500),lesson_type:lesson.lesson_type,status:lesson.status,duration_minutes:lesson.duration_minutes}:null,
   lesson_media:{videos:(media.videos||[]).map((item:any)=>({title:item.title,provider:item.provider,status:item.status,is_private:item.is_private})),resources:(media.resources||[]).map((item:any)=>({title:item.title,resource_type:item.resource_type}))},
   course_count:courses.length,
   note:"The selected lesson content and media metadata are read from the authenticated content workspace. No learner records are included."
  }));
 },[courseData,courseSummary,mods,mod,lesson,media,courses.length]);

 if(!me)return <div className="p-10 text-slate-400">Loading secure workspace…</div>;
 return <Shell roles={me.roles||[]} active="content"><header className="border-b border-white/[.1] pb-6"><p className="section-kicker">Learning operations / Curriculum</p><h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Course content</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Manage the live course hierarchy from course details through modules, lessons, media and learning resources.</p></header>
 {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice ok">{notice}</div>}
 <div className="mt-6 grid min-w-0 gap-4 xl:grid-cols-3">
 <Box title="Courses"><button className="action mb-3 w-full" onClick={()=>setNewCourseOpen(x=>!x)}>{newCourseOpen?"Close":"Create course"}</button>{newCourseOpen&&<div className="mb-3 space-y-2"><input className="field" placeholder="Course title" value={newCourseTitle} onChange={e=>setNewCourseTitle(e.target.value)}/><input className="field" placeholder="Course slug" value={newCourseSlug} onChange={e=>setNewCourseSlug(e.target.value)}/><button className="action w-full" disabled={busy||!newCourseTitle.trim()||!newCourseSlug.trim()} onClick={()=>act(async()=>{const r=await createCourse({title:newCourseTitle,slug:newCourseSlug,ownership:"learnora",status:"draft"});const d=await contentCourses();setCourses(d.courses||[]);setCourse(String(r.course.id));setNewCourseTitle("");setNewCourseSlug("");setNewCourseOpen(false)},"Course created.")}>Create</button></div>}<select className="field" value={course} onChange={e=>setCourse(e.target.value)}>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select>{courseData&&<div className="mt-3 space-y-2"><input className="field" value={courseTitle} onChange={e=>setCourseTitle(e.target.value)} placeholder="Course title"/><input className="field" value={courseSlug} onChange={e=>setCourseSlug(e.target.value)} placeholder="Course slug"/><textarea className="field min-h-20" value={courseDesc} onChange={e=>setCourseDesc(e.target.value)} placeholder="Course description"/><div className="grid grid-cols-2 gap-2"><select className="field" value={courseLevel} onChange={e=>setCourseLevel(e.target.value)}><option>beginner</option><option>intermediate</option><option>advanced</option><option>mixed</option></select><select className="field" value={courseStatus} onChange={e=>setCourseStatus(e.target.value)}><option>draft</option><option>published</option><option>archived</option></select></div><button className="action w-full" disabled={busy} onClick={()=>act(async()=>{await updateCourse(course,{title:courseTitle,slug:courseSlug,description:courseDesc,level:courseLevel,status:courseStatus});const d=await contentCourses();setCourses(d.courses||[])},"Course saved.")}>Save course</button><button className="danger w-full" disabled={busy||courseStatus==="archived"} onClick={()=>act(async()=>{await archiveCourse(course);const d=await contentCourses();setCourses(d.courses||[]);setCourseStatus("archived")},"Course archived.")}>Archive course</button></div>}{courseSummary&&<div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg border border-white/[.06] p-2"><span className="text-slate-500">Modules</span><p className="mt-1 text-slate-200">{courseSummary.module_count??0}</p></div><div className="rounded-lg border border-white/[.06] p-2"><span className="text-slate-500">Lessons</span><p className="mt-1 text-slate-200">{courseSummary.lesson_count??0}</p></div></div>}{courseSummary&&<p className="mt-3 text-xs text-slate-500">{courseSummary.lesson_count?"Course has live curriculum content.":"Course is currently empty — ready for curriculum."}</p>}</Box>
 <Box title="Modules"><div className="flex gap-2"><input className="field" placeholder="New module" value={newMod} onChange={e=>setNewMod(e.target.value)}/><button className="action" disabled={!newMod.trim()||busy} onClick={()=>act(async()=>{const r=await createModule(course,{title:newMod,order_index:mods.length,status:"draft"});setNewMod("");await loadMods();setMod(String(r.module.id))},"Module created.")}>Add</button></div>{mods.map((m,i)=><div className={"item "+(String(m.id)===mod?"active":"")} key={m.id}><button onClick={()=>setMod(String(m.id))} className="flex-1 text-left">{m.title}<span>{m.status}</span></button><button className="mini" disabled={!i} onClick={()=>act(async()=>{const a=[...mods];[a[i-1],a[i]]=[a[i],a[i-1]];setMods(a);await reorderModules(course,a.map((x,j)=>({id:String(x.id),order_index:j})))},"Order saved.")}>↑</button><button className="mini" disabled={i===mods.length-1} onClick={()=>act(async()=>{const a=[...mods];[a[i],a[i+1]]=[a[i+1],a[i]];setMods(a);await reorderModules(course,a.map((x,j)=>({id:String(x.id),order_index:j})))},"Order saved.")}>↓</button></div>)}{mod&&<button className="danger mt-2" onClick={()=>act(async()=>{await archiveModule(mod);await loadMods()},"Module archived.")}>Archive module</button>}</Box>
 <Box title="Lessons"><div className="flex gap-2"><input className="field" placeholder="New lesson" value={newLesson} onChange={e=>setNewLesson(e.target.value)}/><button className="action" disabled={!newLesson.trim()||busy} onClick={()=>act(async()=>{const r=await createLesson(mod,{title:newLesson,order_index:lessons.length,lesson_type:"mixed",status:"draft"});setNewLesson("");await loadLessons(true);setLessonId(String(r.lesson.id))},"Lesson created.")}>Add</button></div>{lessons.map((l,i)=><div className={"item "+(String(l.id)===lessonId?"active":"")} key={l.id}><button onClick={()=>setLessonId(String(l.id))} className="flex-1 text-left">{l.title}<span>{l.lesson_type} · {l.status}</span></button><button className="mini" disabled={!i} onClick={()=>act(async()=>{const a=[...lessons];[a[i-1],a[i]]=[a[i],a[i-1]];setLessons(a);await reorderLessons(mod,a.map((x,j)=>({id:String(x.id),order_index:j})))},"Order saved.")}>↑</button><button className="mini" disabled={i===lessons.length-1} onClick={()=>act(async()=>{const a=[...lessons];[a[i],a[i+1]]=[a[i+1],a[i]];setLessons(a);await reorderLessons(mod,a.map((x,j)=>({id:String(x.id),order_index:j})))},"Order saved.")}>↓</button></div>)}</Box>
 <Box title={lesson?.title||"Lesson detail"} className="xl:col-span-3">{!lesson?<Muted>Select a lesson.</Muted>:<div className="space-y-3"><input className="field" value={title} onChange={e=>setTitle(e.target.value)}/><textarea className="field min-h-20" placeholder="Description" value={desc} onChange={e=>setDesc(e.target.value)}/><div className="grid grid-cols-2 gap-2"><select className="field" value={type} onChange={e=>setType(e.target.value)}>{types.map(x=><option key={x}>{x}</option>)}</select><select className="field" value={status} onChange={e=>setStatus(e.target.value)}>{["draft","published","archived"].map(x=><option key={x}>{x}</option>)}</select></div><input type="number" min="0" className="field" placeholder="Duration minutes" value={duration} onChange={e=>setDuration(e.target.value)}/><RichTextEditor value={body} onChange={setBody}/><button className="action" disabled={busy} onClick={()=>act(async()=>{await updateLesson(lessonId,{title,description:desc,content:body,lesson_type:type,status,duration_minutes:duration?Number(duration):null});await loadLesson()},"Lesson saved.")}>Save lesson</button><button className="danger ml-2" onClick={()=>act(async()=>{await archiveLesson(lessonId);await loadLessons()},"Lesson archived.")}>Archive</button>
 <Media lessonId={lessonId} isAiGenerated={Boolean(courseData?.settings?.ai_generated)} busy={busy} media={media} video={video} setVideo={setVideo} resource={resource} setResource={setResource} act={act} reload={loadLesson}/></div>}</Box>
 </div></Shell>
}
function uploadVideoWithProgress(url:string,file:File,onProgress:(percent:number)=>void):Promise<void>{
 return new Promise((resolve,reject)=>{
  const request=new XMLHttpRequest();
  request.open("PUT",url);
  request.setRequestHeader("Content-Type",file.type);
  request.upload.addEventListener("progress",event=>{
   if(event.lengthComputable)onProgress(Math.min(100,Math.round(event.loaded/event.total*100)));
  });
  request.addEventListener("load",()=>{
   if(request.status>=200&&request.status<300)resolve();
   else reject(new Error("Video upload failed ("+request.status+")."));
  });
  request.addEventListener("error",()=>reject(new Error("Video upload failed because the connection was interrupted.")));
  request.addEventListener("abort",()=>reject(new Error("Video upload was cancelled.")));
  request.send(file);
 });
}
function readVideoDuration(file:File):Promise<number>{
 return new Promise((resolve,reject)=>{
  const objectUrl=URL.createObjectURL(file);
  const player=document.createElement("video");
  player.preload="metadata";
  const cleanup=()=>URL.revokeObjectURL(objectUrl);
  player.onloadedmetadata=()=>{
   const duration=player.duration;
   cleanup();
   if(Number.isFinite(duration))resolve(Math.ceil(duration));
   else reject(new Error("The video duration could not be read."));
  };
  player.onerror=()=>{cleanup();reject(new Error("The MP4 duration could not be read."));};
  player.src=objectUrl;
 });
}
function Media({lessonId,isAiGenerated=false,busy,media,video,setVideo,resource,setResource,act,reload}:any){
 const [videoUploadProgress,setVideoUploadProgress]=useState<number|null>(null);
 const hasVideoReference=video.provider==="supabase"?Boolean(video.storage_path.trim()):Boolean(video.external_video_id.trim()||video.storage_path.trim());
 const hasResourceReference=Boolean(resource.external_url.trim()||resource.storage_path.trim());
 const hasReadyPrivateVideo=(media.videos||[]).some((item:any)=>item.provider==="cloudflare"&&item.status==="ready");
 return <div className="mt-5 space-y-5 border-t border-white/[.07] pt-5">
  <h3 className="font-semibold">Media & resources</h3>
  <section>
   <p className="label">Videos</p>
   {media.videos.map((v:any)=><p className="mt-2 text-xs text-slate-400" key={v.id}>{v.title||"Untitled"} · {v.provider} · {v.status}</p>)}
   <div className="mt-3 grid gap-2">
    <select className="field" value={video.provider} onChange={e=>setVideo({...video,provider:e.target.value})}>{providers.map(x=><option key={x}>{x}</option>)}</select>
    <input className="field" placeholder="Video title" value={video.title} onChange={e=>setVideo({...video,title:e.target.value})}/>
    <input className="field" placeholder="External video ID or reference" value={video.external_video_id} onChange={e=>setVideo({...video,external_video_id:e.target.value})}/>
    <input className="field" placeholder="Storage path (for an existing stored video)" value={video.storage_path} onChange={e=>setVideo({...video,storage_path:e.target.value})}/>
    <label className="block"><span className="label">{isAiGenerated?"Upload human-produced lesson video (MP4, max 5 minutes)":"Upload lesson video (max 2 GB)"}</span><input className="mt-1 block w-full text-xs text-slate-400" type="file" accept={isAiGenerated?"video/mp4":"video/mp4,video/webm,video/quicktime,video/mpeg,video/x-msvideo"} onChange={e=>setVideo({...video,_file:e.target.files?.[0]||null})}/></label>{isAiGenerated&&<p className="text-xs leading-5 text-slate-500">This lesson must be set to Human-produced video in Course Studio. AI-rendered lessons cannot be replaced from this workspace.</p>}{isAiGenerated&&hasReadyPrivateVideo&&<p className="text-xs text-emerald-200">A private lesson video is already attached and ready.</p>}
    {videoUploadProgress!==null&&<div className="mt-2" role="status" aria-live="polite"><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[var(--primary)] transition-all" style={{width:videoUploadProgress+"%"}}/></div><p className="mt-1 text-xs text-slate-400">Uploading lesson video · {videoUploadProgress}%</p></div>}
    <button className="action" disabled={busy||act===undefined||!video._file||(isAiGenerated&&hasReadyPrivateVideo)} onClick={()=>act(async()=>{
     const file=video._file as File;
     if(!file)throw new Error("Select a video file first.");
     if(file.size>2147483648)throw new Error("Video files must be 2 GB or smaller.");
     const title=video.title.trim()||file.name;
     if(isAiGenerated){
      if(file.type!=="video/mp4")throw new Error("AI-generated courses require an MP4 video.");
      const durationSeconds=await readVideoDuration(file);
      if(durationSeconds<1||durationSeconds>300)throw new Error("Keep lesson videos to 5 minutes or less.");
      const ticket=await createCourseStudioVideoUpload(lessonId,{filename:file.name,file_size_bytes:file.size,duration_seconds:durationSeconds,title});
      if(!ticket.upload_url||!ticket.object_key)throw new Error("Private video upload details were not returned.");
      setVideoUploadProgress(0);
      try{
       await uploadVideoWithProgress(ticket.upload_url,file,setVideoUploadProgress);
      }finally{
       setVideoUploadProgress(null);
      }
      await finalizeCourseStudioVideoUpload(lessonId,{object_key:ticket.object_key,file_size_bytes:file.size,duration_seconds:durationSeconds,title});
     }else{
      const ticket=await createVideoUpload(lessonId,{filename:file.name,content_type:file.type,file_size_bytes:file.size,title});
      if(!ticket.signed_url)throw new Error("Upload URL was not returned.");
      setVideoUploadProgress(0);
      try{
       await uploadVideoWithProgress(ticket.signed_url,file,setVideoUploadProgress);
      }finally{
       setVideoUploadProgress(null);
      }
      await createVideo(lessonId,{provider:"supabase",title,storage_path:ticket.path,file_size_bytes:file.size,mime_type:file.type,status:"ready",is_private:true});
     }
     setVideo({provider:"youtube",title:"",external_video_id:"",storage_path:"",status:"ready",is_private:true});
     await reload();
    },"Video uploaded and attached.")}>{videoUploadProgress!==null?"Uploading video…":"Upload & attach video"}</button>
    <label className="block text-xs text-slate-500">Processing state<select className="field mt-1" value={video.status} onChange={e=>setVideo({...video,status:e.target.value})}><option value="pending">Pending</option><option value="processing">Processing</option><option value="ready">Ready</option><option value="failed">Failed</option></select></label>
    <button className="action" disabled={busy||!hasVideoReference} onClick={()=>act(async()=>{
     await createVideo(lessonId,{...video,external_video_id:video.external_video_id.trim()||null,storage_path:video.storage_path.trim()||null,title:video.title.trim()||null});
     setVideo({provider:"youtube",title:"",external_video_id:"",storage_path:"",status:"pending",is_private:true});
     await reload();
    },"Video metadata added.")}>Add video metadata</button>
   </div>
  </section>
  <section className="border-t border-white/[.07] pt-5">
   <p className="label">Resources</p>
   {media.resources.map((r:any)=><p className="mt-2 break-words text-xs text-slate-400" key={r.id}>{r.title} · {r.resource_type}{r.external_url?" · "+r.external_url:""}{r.storage_path?" · "+r.storage_path:""}</p>)}
   <div className="mt-3 grid gap-2">
    <input className="field" placeholder="Resource title" value={resource.title} onChange={e=>setResource({...resource,title:e.target.value})}/>
    <select className="field" value={resource.resource_type} onChange={e=>setResource({...resource,resource_type:e.target.value})}><option value="document">Document</option><option value="pdf">PDF</option><option value="spreadsheet">Spreadsheet</option><option value="image">Image</option><option value="link">Link</option><option value="dataset">Dataset</option><option value="other">Other</option></select>
    <input type="url" className="field" placeholder="External resource URL (https://…)" value={resource.external_url} onChange={e=>setResource({...resource,external_url:e.target.value})}/>
    <input className="field" placeholder="Existing storage path" value={resource.storage_path} onChange={e=>setResource({...resource,storage_path:e.target.value})}/>
    <label className="block"><span className="label">Upload a resource file (max 100 MB)</span><input className="mt-1 block w-full text-xs text-slate-400" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.gif,.txt,.zip,.json,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/jpeg,image/png,image/webp,image/gif,text/plain,application/zip,application/json" onChange={e=>setResource({...resource,_file:e.target.files?.[0]||null})}/></label>
    <button className="action" disabled={busy||!resource._file} onClick={()=>act(async()=>{
     const file=resource._file as File;
     if(!file)throw new Error("Select a resource file first.");
     if(file.size>104857600)throw new Error("Resource files must be 100 MB or smaller.");
     const allowed=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/csv","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","image/jpeg","image/png","image/webp","image/gif","text/plain","application/zip","application/json"];
     if(!allowed.includes(file.type))throw new Error("This resource file type is not supported.");
     const ticket=await createResourceUpload(lessonId,{filename:file.name,content_type:file.type,file_size_bytes:file.size,title:resource.title.trim()||file.name});
     if(!ticket.signed_url)throw new Error("Resource upload URL was not returned.");
     const upload=await fetch(ticket.signed_url,{method:"PUT",headers:{"Content-Type":file.type},body:file});
     if(!upload.ok)throw new Error("Resource upload failed ("+upload.status+").");
     const resourceType=file.type==="application/pdf"?"pdf":file.type.startsWith("image/")?"image":["application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(file.type)?"spreadsheet":["text/csv","application/json"].includes(file.type)?"dataset":"document";
     await createResource(lessonId,{title:resource.title.trim()||file.name,resource_type:resourceType,storage_path:ticket.path,file_size_bytes:file.size});
     setResource({title:"",resource_type:"document",external_url:"",storage_path:""});
     await reload();
    },"Resource uploaded and attached.")}>Upload & attach resource</button>
    <button className="action" disabled={busy||!resource.title.trim()||!hasResourceReference} onClick={()=>act(async()=>{
     if(resource.external_url.trim()&&!/^https:\/\//i.test(resource.external_url.trim()))throw new Error("External resources must use HTTPS.");
     await createResource(lessonId,{...resource,title:resource.title.trim(),external_url:resource.external_url.trim()||null,storage_path:resource.storage_path.trim()||null});
     setResource({title:"",resource_type:"document",external_url:"",storage_path:""});
     await reload();
    },"Resource added.")}>Add resource</button>
   </div>
  </section>
 </div>
}
function Box({title,children,className=""}:{title:string;children:React.ReactNode;className?:string}){return <section className={"panel min-w-0 "+className}><h2>{title}</h2>{children}</section>}
function Muted({children}:{children:React.ReactNode}){return <p className="muted">{children}</p>}