import phantomImg from "@/assets/brand/phantom-clean.png";
import {EDITION} from "@/lib/edition";
export function EditionLockup({className="",compact=false}:{className?:string;compact?:boolean}){
return <div className={"tpt-lockup "+(compact?"tpt-lockup--compact ":"")+className} aria-label={EDITION.name}><img src={EDITION.logo} alt="Tu Pra Tu Podcast c/ Cardo" width={600} height={385} decoding="async"/><span aria-hidden="true">×</span><img src={phantomImg} alt="PHANTOM" decoding="async"/></div>;
}
