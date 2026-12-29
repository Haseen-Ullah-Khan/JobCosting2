/* Branded, local-only job receipt exports. No records leave this browser. */
(() => {
  'use strict';
  const csv = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const asDate = value => value ? new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(`${value}T12:00:00`)) : '—';
  const status = value => ({active:'In progress',quoted:'Quote sent',completed:'Finished',archived:'Archived'}[value] || value || '—');
  const safeName = value => String(value||'jobs').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase() || 'jobs';
  const totals = (jobs,costs) => jobs.map(job => {
    const rows = costs.filter(cost => cost.jobId === job.id).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||''));
    const spent = rows.reduce((sum,cost)=>sum+(Number(cost.amount)||0),0), price=Number(job.price)||0;
    return {job,rows,spent,profit:price-spent,margin:price?((price-spent)/price*100):null};
  });
  function download(filename,blob){
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=filename;link.style.display='none';document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function receiptCsv(records,currency,generated){
    const rows=[['JobTrack +','JOBS & COSTS'],['Job cost receipt',records.length===1?records[0].job.name:'All jobs'],['Generated',generated],['Currency',currency],[],['Job','Customer','Status','Job price','Planned cost limit','Costs so far','Estimated profit / loss','Profit margin','Start date','Due date','Job notes','Cost category','Cost description','Cost amount','Cost date','Receipt / reference']];
    records.forEach(({job,rows:costs,spent,profit,margin})=>{
      const details=costs.length?costs:[null];
      details.forEach(cost=>rows.push([job.name,job.customer,status(job.status),Number(job.price)||0,Number(job.budget)||0,spent,profit,margin===null?'':`${margin.toFixed(1)}%`,asDate(job.startDate),asDate(job.dueDate),job.notes||'',cost?.category||'',cost?.description||'',cost?Number(cost.amount)||0:'',cost?asDate(cost.date):'',cost?.reference||'']));
    });
    return '\uFEFF'+rows.map(row=>row.map(csv).join(',')).join('\r\n');
  }
  function exportCsv(jobs,costs,currency,jobId){
    const selected=jobId?jobs.filter(job=>job.id===jobId):jobs;
    if(!selected.length)return false;
    const records=totals(selected,costs),stamp=asDate(new Date().toISOString().slice(0,10));
    const name=jobId?safeName(selected[0].name):'all-jobs';
    download(`jobtrack-${name}-receipt-${new Date().toISOString().slice(0,10)}.csv`,new Blob([receiptCsv(records,currency,stamp)],{type:'text/csv;charset=utf-8'}));
    return true;
  }
  function pdfText(value){
    return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[^\x20-\x7E]/g,'?').replace(/([\\()])/g,'\\$1');
  }
  function pdfReceipt(records,currency,generated){
    const pageWidth=595,pageHeight=842,pages=[];
    const color=(hex)=>{const value=String(hex).replace('#','');const rgb=[0,2,4].map(index=>(parseInt(value.slice(index,index+2),16)/255).toFixed(3));return rgb.join(' ');};
    const rect=(x,y,w,h,fill)=>`${color(fill)} rg ${x} ${y} ${w} ${h} re f`;
    const line=(x1,y1,x2,y2,stroke='#E2E8E4',width=1)=>`${color(stroke)} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`;
    const text=(value,x,y,size=10,fill='#26352F',font='F1')=>`BT /${font} ${size} Tf ${color(fill)} rg ${x} ${y} Td (${pdfText(value)}) Tj ET`;
    const wrap=(value,max=72)=>{const words=pdfText(value).split(/\s+/),lines=[];let current='';words.forEach(word=>{if((current+' '+word).trim().length>max&&current){lines.push(current);current=word;}else current=(current+' '+word).trim();});if(current)lines.push(current);return lines.length?lines:[''];};
    const moneyValue=value=>`${currency} ${new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0)}`;
    records.forEach(({job,rows,spent,profit,margin})=>{
      let page=[],y=842;
      const addFooter=()=>{page.push(line(42,48,553,48));page.push(text('Prepared with JobTrack | Your jobs and costs, clearly accounted for.',42,32,8,'#849087'));};
      const heading=()=>{
        page.push(rect(0,833,pageWidth,9,'#10544F'));
        page.push(rect(42,767,42,42,'#10544F'));
        page.push(text('J+',52,778,22,'#FFFFFF','F2'));
        page.push(text('JobTrack',96,795,19,'#183C35','F2'));
        page.push(text('JOBS & COSTS',97,778,8,'#64756B'));
        page.push(text('JOB COST RECEIPT',411,797,9,'#10544F','F2'));
        page.push(text(`Prepared ${generated}`,411,779,8,'#64756B'));
        page.push(text(job.name,42,699,22,'#1F3029','F2'));
        page.push(text(job.customer||'Customer not provided',42,680,11,'#64736B'));
        page.push(rect(411,683,142,22,'#EAF1ED'));
        page.push(text(status(job.status).toUpperCase(),419,691,8,'#10544F','F2'));
        page.push(text(`Due ${asDate(job.dueDate)}`,411,666,9,'#64736B'));
        page.push(line(42,662,553,662));
        y=641;
      };
      heading();
      page.push(text('JOB DETAILS',42,y,9,'#718078','F2')); y-=19;
      const details=[['Job price',moneyValue(job.price)],['Planned cost limit',moneyValue(job.budget)],['Start date',asDate(job.startDate)],['Due date',asDate(job.dueDate)]];
      details.forEach((item,index)=>{const x=42+(index%2)*258, yy=y-Math.floor(index/2)*39;page.push(text(item[0].toUpperCase(),x,yy,8,'#849087','F2'));page.push(text(item[1],x,yy-16,11,'#26352F','F2'));});
      y-=95;
      page.push(rect(42,y-52,511,66,'#F2F6F3'));
      page.push(text('TOTAL COSTS',56,y-9,8,'#65756B','F2'));page.push(text(moneyValue(spent),56,y-31,15,'#26352F','F2'));
      page.push(text(profit<0?'ESTIMATED LOSS':'ESTIMATED PROFIT',236,y-9,8,profit<0?'#AD4D3E':'#17665F','F2'));page.push(text(moneyValue(profit),236,y-31,15,profit<0?'#AD4D3E':'#17665F','F2'));
        page.push(text('MARGIN',433,y-9,8,'#65756B','F2'));page.push(text(margin===null?'—':`${margin.toFixed(1)}%`,433,y-31,15,'#26352F','F2'));
      y-=82;
      page.push(text('COST DETAILS',42,y,9,'#718078','F2'));y-=17;
      const tableHeader=()=>{page.push(rect(42,y-5,511,22,'#EAF1ED'));[['DATE',50],['CATEGORY',133],['DESCRIPTION',244],['REFERENCE',407],['AMOUNT',493]].forEach(([label,x])=>page.push(text(label,x,y+2,7,'#53645A','F2')));y-=20;};
      tableHeader();
      if(!rows.length){page.push(text('No cost entries recorded for this job.',50,y,9,'#78857D'));y-=14;}
      const costRows=rows.map(cost=>({cost,description:wrap(cost.description||'Unspecified cost',34),reference:wrap(cost.reference||'—',16)}));
      const totalCostLines=costRows.reduce((sum,row)=>sum+Math.max(row.description.length,row.reference.length),0);
      const noteLines=job.notes?wrap(job.notes,96):[];
      const footerSpace=90,noteSpace=noteLines.length?34+noteLines.length*10:0;
      const availableCostSpace=Math.max(0,y-footerSpace-noteSpace);
      const lineHeight=totalCostLines?Math.min(10,Math.max(3,(availableCostSpace-costRows.length*2)/totalCostLines)):10;
      const rowFont=Math.max(2.7,Math.min(7.2,lineHeight*.72));
      costRows.forEach(({cost,description,reference})=>{
        const lines=Math.max(description.length,reference.length),rowHeight=lines*lineHeight+2;
        page.push(text(asDate(cost.date),50,y,rowFont,'#53645A'));
        page.push(text(cost.category||'Other',133,y,rowFont,'#53645A'));
        description.forEach((lineText,i)=>page.push(text(lineText,244,y-i*lineHeight,rowFont,'#26352F')));
        reference.forEach((lineText,i)=>page.push(text(lineText,407,y-i*lineHeight,Math.max(2.6,rowFont-.5),'#718078')));
        page.push(text(moneyValue(cost.amount),493,y,rowFont,'#26352F','F2'));
        y-=rowHeight;page.push(line(50,y+1,553,y+1,'#EDF0ED',.6));
      });
      if(job.notes){
        y-=14;page.push(text('JOB NOTES',42,y,9,'#718078','F2'));y-=17;
        const noteLeading=noteLines.length?Math.min(11,(noteSpace-34)/noteLines.length):11;
        noteLines.forEach(note=>{page.push(text(note,42,y,Math.max(3,Math.min(8,noteLeading*.72)),'#53645A'));y-=noteLeading;});
      }
      addFooter();pages.push(page.join('\n'));
    });
    const objects=[];const add=value=>(objects.push(value),objects.length);
    const fontRegular=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const fontBold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    const pageIds=[],contentIds=[];
    pages.forEach(content=>{
      const bytes=new TextEncoder().encode(content);
      contentIds.push(add(`<< /Length ${bytes.length} >>\nstream\n${content}\nendstream`));
      pageIds.push(add(''));
    });
    const pagesId=add('');
    pageIds.forEach((id,index)=>{objects[id-1]=`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentIds[index]} 0 R >>`;});
    objects[pagesId-1]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    const catalog=add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    let pdf='%PDF-1.4\n%JobTrack\n',offsets=[0];
    objects.forEach((object,index)=>{offsets.push(new TextEncoder().encode(pdf).length);pdf+=`${index+1} 0 obj\n${object}\nendobj\n`;});
    const xref=new TextEncoder().encode(pdf).length;
    pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length+1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([pdf],{type:'application/pdf'});
  }
  function exportPdf(jobs,costs,currency,jobId){
    const selected=jobId?jobs.filter(job=>job.id===jobId):jobs;
    if(!selected.length)return false;
    const records=totals(selected,costs),date=new Date().toISOString().slice(0,10),name=jobId?safeName(selected[0].name):'all-jobs';
    download(`jobtrack-${name}-receipt-${date}.pdf`,pdfReceipt(records,currency,asDate(date)));
    return true;
  }
  window.JobTrackExports={pdf:exportPdf,csv:exportCsv};
})();
