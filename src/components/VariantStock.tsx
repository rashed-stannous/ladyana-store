import React from 'react'
import {available,options,grid,sumStock,remaining} from '../inventory'
import './VariantStock.css'

export function VariantEditor({edit,setEdit,colours,sizes}:any) {
  const counts=grid(edit,colours,sizes)
  const total=sumStock(counts)
  const first=edit.id && !edit.variant_stock
  const missing=!Number.isFinite(total)
  return <div className="wide variant-editor">
    <label className="variant-toggle"><input type="checkbox" checked={!!edit.tracked} disabled={!!edit.variant_stock}
      onChange={e=>setEdit({...edit,tracked:e.target.checked})}/> Track stock by colour and size</label>
    {!edit.tracked ? <p>All options share one stock count. Enable only after checking physical quantities.</p> :
    <>
      <p>Enter available units only. Use 0 for sold-out options. Count each pair under one listing only.</p>
      {first && <p>Allocate the existing <b>{edit.initialStock}</b> units. Once saved, tracked options stay on file for cancellations.</p>}
      {!!edit.variant_stock && <p>Keep existing colours and sizes for returns. Set discontinued options to zero.</p>}
      <div className="variant-grid"><table><thead><tr><th>Colour</th>{sizes.map((s:string)=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{colours.map((c:string)=><tr key={c}><th>{c}</th>{sizes.map((s:string)=>{
          const n=counts[c][s]
          return <td key={s}><input aria-label={c+' / '+s} type="number" inputMode="numeric" min={0} max={2147483647} step={1} required
            value={Number.isFinite(n)?n:''} placeholder="–" className={n===0?'empty':n===1?'last':''}
            onChange={e=>setEdit({...edit,counts:{...edit.counts,[c]:{...edit.counts?.[c],[s]:e.target.value===''?null:Number(e.target.value)}}})}/></td>
        })}</tr>)}</tbody></table></div>
      <div className="variant-summary" role="status">{!sizes.length||!colours.length?'Enter sizes and colours above.':missing?'Complete every count.':'Available stock: '+total+(first&&total!==edit.initialStock?' / required '+edit.initialStock:'')}</div>
      <small>Amber = last unit. Red = sold out.</small>
    </>}
  </div>
}
export function VariantPicker({product:p,colour,size,change,bag}:any) {
  const stock=available(p,colour,size)
  return <>
    <h4>Colour — {colour}</h4>
    <div className="chips">{p.colours.map((c:string)=><button key={c} aria-pressed={colour===c}
      disabled={!p.sizes.some((s:string)=>available(p,c,s)>0)}
      className={colour===c?'chosen':''} onClick={()=>change(options(p,c,size))}>{c}</button>)}</div>
    <h4>Choose your size</h4>
    <div className="chips">{p.sizes.map((s:string)=>{
      const out=!available(p,colour,s)
      return <button key={s} disabled={out} aria-pressed={size===s} aria-label={s+(out?' sold out':'')}
        className={size===s&&!out?'chosen':''} onClick={()=>change({colour,size:s})}>{s}</button>
    })}</div>
    <p className="variant-message" role="status">{!stock?'Sold out in this colour and size':remaining(p,bag,colour,size)<=0?'All available units are in your bag':stock===1?'Last one in this size':stock+' available in this size'}</p>
  </>
}
