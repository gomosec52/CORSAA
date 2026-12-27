import '@fontsource-variable/manrope'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './styles.css'
import { createElement, Share2, Play, Settings2, ChevronLeft, ChevronRight, X, RotateCcw, SkipForward, Link2, Star, Eye, EyeOff, Upload, Trash2, Film } from 'lucide'
const icons = {share:Share2, play:Play, settings:Settings2,prev:ChevronLeft,next:ChevronRight,close:X,again:RotateCcw,skip:SkipForward,copy:Link2,star:Star,eye:Eye,hide:EyeOff,upload:Upload,trash:Trash2,film:Film}
export const $ = s=>document.querySelector(s)
export function icon(name){
 const el=createElement(icons[name])
 el.setAttribute('aria-hidden','true')
 el.classList.add('icon',name)
 return el
}
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(icon(el.dataset.icon)))
export function make(tag,text,cls){
 const el=document.createElement(tag)
 if(text!==undefined) el.textContent=text
 if(cls) el.className=cls
 return el
}
export function thumbnail(item) {
 const img=make('img')
 img.alt=''; img.loading='lazy';img.decoding='async'
 img.src=item.poster
 return img
}
