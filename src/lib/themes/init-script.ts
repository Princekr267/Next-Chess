import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { THEME_LIST, THEME_STORAGE_KEY } from "./registry";
import { SUN_STORAGE_KEY, sunState } from "./sun";
import { NIGHT_CYCLE_PALETTE, sampleSunCycle } from "./sun-cycle";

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
  const summerStopColors = [0, 0.25, 0.5, 0.75, 1].map((p) => {
    const s = sunState(p);
    const cy = sampleSunCycle(p);
    return {
      p,
      c: s.canvasTint,
      tc: s.themeColor,
      gt: s.glazeTint,
      sd: s.sandTint,
      ca: s.clockArcColor,
      top: s.skyStops[0],
      bot: s.skyStops[1],
      ct: cy.skyTop,
      cm: cy.skyMid,
      cb: cy.skyBottom,
      cw: cy.wash,
      dt2: cy.duneTop,
      db2: cy.duneBottom,
      dx: s.dx,
      dy: s.dy,
      sl: s.shadowLength,
      sh: s.shadeHue.join(", "),
      vx: `${(s.x * 100).toFixed(2)}vw`,
      vy: `${(s.y * 100).toFixed(2)}dvh`,
      sx2: (s.dx * s.shadowLength).toFixed(2),
      sy2: (s.dy * s.shadowLength).toFixed(2),
      gx: s.glazeX,
      gy: s.glazeY,
      go: s.glazeOpacity,
      la: s.lightAngleDeg,
      lt: s.lightTileTint,
      dt: s.darkTileTint,
      pdx: (s.dx * 2.2).toFixed(2),
      pdy: (s.dy * 2.2).toFixed(2),
      sx: `${(s.dx * 26).toFixed(1)}deg`,
    };
  });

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
    'if(mode==="manual"){if(req==="evergreen"){req="monsoon";}if(req&&Object.prototype.hasOwnProperty.call(live,req)){id=req;}}',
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
    'if(id==="summer"){r.dataset.summerTheme="true";}else{delete r.dataset.summerTheme;}',
    'if(id==="monsoon"){r.dataset.monsoonTheme="true";}else{delete r.dataset.monsoonTheme;}',
    'if(prefs&&prefs.reduceEffects){r.dataset.reduceEffects="true";}else{delete r.dataset.reduceEffects;}',
    `var col=(live[id]&&live[id].c)||${JSON.stringify(fallbackColor)},mcol=col;`,
    'if(id==="frost"){col="#0e141a";}',
    'if(id==="summer"){',
    `var sr=window.localStorage.getItem(${JSON.stringify(SUN_STORAGE_KEY)}),sp=null;`,
    "if(sr){try{sp=JSON.parse(sr);}catch(se){sp=null;}}",
    "var sph=0.5,snt=0;",
    'var snm=window.localStorage.getItem("next_chess_summer_night_v1")==="1";',
    'if(snm){sph=1;snt=1;}else if(!sp||sp.mode==="live"){var dn=new Date(),mins=dn.getHours()*60+dn.getMinutes();if(mins>=1110||mins<360){sph=mins>=1110||mins<180?1:0;snt=1;}else{sph=(mins-360)/750;}}',
    'else if(typeof sp.phase==="number"&&isFinite(sp.phase)){sph=Math.max(0,Math.min(1,sp.phase));}',
    'if(snt){r.dataset.sunNight="true";}else{delete r.dataset.sunNight;}',
    `var kfs=${JSON.stringify(summerStopColors)},best=kfs[2],bd=9;`,
    "for(var i=0;i<kfs.length;i++){var dd=Math.abs(sph-kfs[i].p);if(dd<bd){bd=dd;best=kfs[i];}}",
    'col=snt?"#0d1b26":best.c;mcol=snt?"#0d1b26":best.tc;',
    'r.style.setProperty("--sun-phase",String(sph));',
    'r.style.setProperty("--sun-dx",String(best.dx));',
    'r.style.setProperty("--sun-dy",String(best.dy));',
    'r.style.setProperty("--sun-slen",String(best.sl));',
    'r.style.setProperty("--sun-vx",best.vx);',
    'r.style.setProperty("--sun-vy",best.vy);',
    'r.style.setProperty("--sun-shadow-x",best.sx2);',
    'r.style.setProperty("--sun-shadow-y",best.sy2);',
    'r.style.setProperty("--shade-hue",best.sh);',
    'r.style.setProperty("--clay-bg",snt?"#132533":best.gt);',
    'r.style.setProperty("--clay-bg-surface",snt?"#132533":best.gt);',
    'r.style.setProperty("--surface-well",snt?"#0d1b26":best.sd);',
    'r.style.setProperty("--sun-clock-arc",best.ca);',
    'r.style.setProperty("--sun-glaze-x",best.gx+"%");',
    'r.style.setProperty("--sun-glaze-y",best.gy+"%");',
    'r.style.setProperty("--sun-glaze-op",String(best.go));',
    'r.style.setProperty("--light-angle",best.la+"deg");',
    'r.style.setProperty("--sun-sky-top",best.top);',
    'r.style.setProperty("--sun-sky-bottom",best.bot);',
    `var cn=${JSON.stringify({
      ct: NIGHT_CYCLE_PALETTE.skyTop,
      cm: NIGHT_CYCLE_PALETTE.skyMid,
      cb: NIGHT_CYCLE_PALETTE.skyBottom,
      cw: NIGHT_CYCLE_PALETTE.wash,
      dt2: NIGHT_CYCLE_PALETTE.duneTop,
      db2: NIGHT_CYCLE_PALETTE.duneBottom,
    })},cs=snt?cn:best;`,
    'r.style.setProperty("--sun-cycle-sky-top",cs.ct);',
    'r.style.setProperty("--sun-cycle-sky-mid",cs.cm);',
    'r.style.setProperty("--sun-cycle-sky-bottom",cs.cb);',
    'r.style.setProperty("--sun-cycle-wash",cs.cw);',
    'r.style.setProperty("--sun-cycle-dune-top",cs.dt2);',
    'r.style.setProperty("--sun-cycle-dune-bottom",cs.db2);',
    'r.style.setProperty("--board-sq-light",best.lt);',
    'r.style.setProperty("--board-sq-dark",best.dt);',
    'r.style.setProperty("--sun-piece-dx",best.pdx+"px");',
    'r.style.setProperty("--sun-piece-dy",best.pdy+"px");',
    'r.style.setProperty("--sun-skew-x",best.sx);',
    "}",
    "r.style.backgroundColor=col;",
    'var m=d.querySelector(\'meta[name="theme-color"]\');',
    'if(!m){m=d.createElement("meta");m.setAttribute("name","theme-color");if(d.head)d.head.appendChild(m);}',
    'm.setAttribute("content",mcol);',
    "}catch(e){}})();",
  ].join("");
}
