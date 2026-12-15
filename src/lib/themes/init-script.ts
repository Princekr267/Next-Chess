import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { THEME_LIST, THEME_STORAGE_KEY } from "./registry";

export const THEME_SWITCHING_ATTR = "themeSwitching";
export const THEME_SWITCH_DURATION_MS = 240;

/**
 * Generates a compact, exception-safe inline `<head>` script executed with
 * Next.js `<Script strategy="beforeInteractive">` before hydration/first paint.
 * Resolves `data-theme`, `data-winter-theme`, `data-reduce-effects`,
 * `data-reduce-motion`, `<meta name="theme-color">`, and an initial canvas
 * background color fallback from localStorage + viewer local time so static
 * App Router routes render zero theme flash and zero hydration mismatch.
 */
export function buildThemeInitScript(): string {
  const liveMap: Record<
    string,
    { c: string; w: [number, number, number, number] | null }
  > = {};

  for (const theme of THEME_LIST) {
    if (theme.status !== "live") continue;
    liveMap[theme.id] = {
      c: theme.themeColor,
      w:
        theme.category === "season" && theme.window
          ? [
              theme.window.startMonth,
              theme.window.startDay,
              theme.window.endMonth,
              theme.window.endDay,
            ]
          : null,
    };
  }

  const fallbackColor = liveMap.classic?.c ?? "#43341e";

  return [
    "(function(){try{",
    "var d=document,r=d.documentElement;",
    `if(window.localStorage.getItem(${JSON.stringify(REDUCE_MOTION_STORAGE_KEY)})==="1"){r.dataset.reduceMotion="true";}`,
    `var raw=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});`,
    "var prefs=null;if(raw){try{prefs=JSON.parse(raw);}catch(pe){prefs=null;}}",
    `if(!prefs){prefs=window.localStorage.getItem(${JSON.stringify(FESTIVE_STORAGE_KEY)})==="false"?{mode:"off"}:{mode:"auto"};}`,
    'var mode=prefs&&typeof prefs==="object"?prefs.mode:"auto";',
    'var req=prefs&&typeof prefs==="object"?prefs.themeId:undefined;',
    `var live=${JSON.stringify(liveMap)};`,
    'var id="classic";',
    'if(mode==="manual"){if(req&&Object.prototype.hasOwnProperty.call(live,req)){id=req;}}',
    'else if(mode!=="off"){',
    "var now=new Date(),cur=(now.getMonth()+1)*100+now.getDate();",
    "for(var k in live){",
    "if(!Object.prototype.hasOwnProperty.call(live,k))continue;",
    "var win=live[k].w;if(!win)continue;",
    "var st=win[0]*100+win[1],en=win[2]*100+win[3];",
    "if(st<=en?(cur>=st&&cur<=en):(cur>=st||cur<=en)){id=k;break;}",
    "}",
    "}",
    "r.dataset.theme=id;",
    'if(id==="frost"){r.dataset.winterTheme="true";}else{delete r.dataset.winterTheme;}',
    'if(prefs&&prefs.reduceEffects){r.dataset.reduceEffects="true";}else{delete r.dataset.reduceEffects;}',
    `var col=(live[id]&&live[id].c)||${JSON.stringify(fallbackColor)};`,
    "r.style.backgroundColor=col;",
    'var m=d.querySelector(\'meta[name="theme-color"]\');',
    'if(!m){m=d.createElement("meta");m.setAttribute("name","theme-color");if(d.head)d.head.appendChild(m);}',
    'm.setAttribute("content",col);',
    "}catch(e){}})();",
  ].join("");
}
