import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type RequestRow = { id:string; auth_user_id:string; current_editor_id:string|null; requested_editor_id:string|null; requested_editor_name:string; reason:string; requested_at:string; status:string };
export function AdminEditorIdentityRequests({ editorName }: { editorName:string }) {
 const [rows,setRows]=useState<RequestRow[]>([]);
 const [names,setNames]=useState<Record<string,string>>({});
 const [error,setError]=useState('');
 const [open,setOpen]=useState(false);
 const load=useCallback(async()=>{
  if(!supabase)return;
  const {data,error}=await supabase.from('member_editor_identity_change_requests').select('*').eq('status','PENDING').order('requested_at',{ascending:true}).limit(100);
  if(error){setError('Không tải được yêu cầu đổi người sửa.');return;}
  const items=(data??[]) as RequestRow[];setRows(items);
  const ids=[...new Set(items.flatMap(x=>[x.current_editor_id,x.requested_editor_id]).filter(Boolean) as string[])];
  if(ids.length){const {data:identities}=await supabase.from('member_editor_identities').select('id,editor_name').in('id',ids);const map:Record<string,string>={};for(const x of identities??[])map[x.id]=x.editor_name;setNames(map);}
 },[]);
 useEffect(()=>{void load();if(!supabase)return;const timer=window.setInterval(load,10000);return()=>window.clearInterval(timer);},[load]);
 const review=async(row:RequestRow,approve:boolean)=>{
  if(!supabase)return;
  const {error}=await supabase.from('member_editor_identity_change_requests').update({status:approve?'APPROVED':'REJECTED',reviewed_at:new Date().toISOString(),reviewed_by:editorName.trim()||'Admin'}).eq('id',row.id).eq('status','PENDING');
  if(error){setError('Không cập nhật được yêu cầu.');return;}setError('');await load();
 };
 if(!rows.length&&!error)return null;
 return <div className="fixed bottom-24 left-3 z-[145] w-[min(22rem,calc(100vw-1.5rem))]">
  <button type="button" onClick={()=>setOpen(v=>!v)} className="rounded-full border border-amber-300 bg-red-950 px-4 py-3 text-xs font-extrabold text-amber-50 shadow-xl">Yêu cầu đổi người sửa ({rows.length})</button>
  {open && <section className="mt-2 max-h-[55vh] overflow-y-auto rounded-xl border border-amber-300 bg-white p-3 shadow-2xl">
  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold text-red-950">Yêu cầu đổi người sửa ({rows.length})</h3><button type="button" onClick={()=>setOpen(false)} className="text-xs font-bold text-stone-600">Đóng</button></div>
  {error&&<p className="mt-2 text-xs text-red-700">{error}</p>}
  {rows.map(row=><div key={row.id} className="mt-2 rounded-lg border border-stone-200 bg-amber-50 p-3">
   <p className="text-xs text-stone-700">Từ: <b>{names[row.current_editor_id??'']??'Chưa rõ'}</b></p>
   <p className="text-xs text-stone-700">Xin chuyển sang: <b>{names[row.requested_editor_id??'']??row.requested_editor_name}</b></p>
   {row.reason&&<p className="mt-1 text-xs text-stone-600">Lý do: {row.reason}</p>}
   <div className="mt-2 flex gap-2"><button onClick={()=>void review(row,true)} className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Đồng ý</button><button onClick={()=>void review(row,false)} className="flex-1 rounded-lg bg-stone-600 px-3 py-2 text-xs font-bold text-white">Từ chối</button></div>
  </div>)}
 </section>}
 </div>;
}
