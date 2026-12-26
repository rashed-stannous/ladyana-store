import React,{useState} from 'react';
import {responsiveSrcSet} from '../imageVariants';
type Props=React.ImgHTMLAttributes<HTMLImageElement> & {src:string;sizes:string};
export function ResponsiveImage({src,sizes,loading='lazy',decoding='async',onError,...props}:Props){
  const [failed,setFailed]=useState<string|null>(null);
  // Keep the original src for fallback, CSS selectors and browsers without srcset.
  // Do not fetch any gallery originals unless selected at a suitable resolution or zoomed.
  const srcSet=failed===src?'':responsiveSrcSet(src);
  return <img {...props} srcSet={srcSet||undefined} sizes={srcSet?sizes:undefined} loading={loading} decoding={decoding} src={src} onError={e=>{if(srcSet)setFailed(src);else onError?.(e)}}/>;
}
