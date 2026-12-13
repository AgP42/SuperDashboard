/**
 * Dashboard: root router. Bubble tap → Dashboard surface; toolbar button →
 * Settings surface. See docs/dashboard-spec.md.
 * @format
 */
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {DeviceEventEmitter, NativeModules, ScrollView, Text, View} from 'react-native';

import {getRoute, setRoute, Route} from './src/route';
import {DashboardConfig, loadConfig, saveConfig, blockHeightPx, LINE_FACTOR, ROW_FACTOR, SPACING_DEFAULTS, textScaleOf, headingScaleOf, FONT_WEIGHT} from './src/config';
import {leavePlugin} from './src/bubble';
import {tscale, ZoneView} from './src/zones';
import {fontFamilyFor, setBlockGap, setCornerRadius, setLook, setTitleLook, ThemedButton, ui} from './src/ui';
import {SettingsScreen} from './src/settings';
import {autoRefreshTitles} from './src/notetoc';
import {forgetListings, invalidateHotDirs} from './src/scanner';
import {markOpen, ready, timed} from './src/perf';


const {DashboardNative} = NativeModules;


/** An EXPANDED block that reads the shared title database (Contents, or Search
 *  with headings): only these make the open refresh it. A collapsed block isn't
 *  mounted (zones.tsx), so it would pay for an OCR pass nobody sees. */
function needsTitles(z: DashboardConfig['zones'][number]): boolean {
  return !z.collapsed && (z.type === 'toc' || (z.type === 'search' && !!(z as any).searchTitles));
}

function App(): React.JSX.Element {
  const [route, setRouteState] = useState<Route>(getRoute());
  useEffect(() => {
    setRouteState(getRoute());
    const sub = DeviceEventEmitter.addListener('dashboard_route', (r: Route) => setRouteState(r));
    return () => sub.remove();
  }, []);
  return route === 'dashboard' ? <DashboardScreen /> : <SettingsScreen />;
}

/** A fixed-height block whose inner scroll turns on ONLY when its content
 *  overflows. A block that fits stays non-scrolling, so a drag started on it
 *  scrolls the whole page; a drag on an overflowing block scrolls the block. */
function FixedBlock({height, children}: {height: number; children: React.ReactNode}) {
  const [overflow, setOverflow] = useState(false);
  return (
    <View style={{height}}>
      <ScrollView
        nestedScrollEnabled
        scrollEnabled={overflow}
        showsVerticalScrollIndicator={overflow}
        onContentSizeChange={(_w, h) => setOverflow(h > height + 1)}>
        {children}
      </ScrollView>
    </View>
  );
}

function DashboardScreen(): React.JSX.Element {
  const [cfg, setCfg] = useState<DashboardConfig | null>(null);
  // `nonce` bumps every time the dashboard is (re)entered → live data (Recent)
  // and config re-read even though the view may be kept mounted across opens.
  const [nonce, setNonce] = useState(0);
  // Reload config + bump `nonce` on mount and every dashboard (re)entry, so
  // zones re-read their data against the fresh config in one render even though
  // the view is kept mounted across opens. The bubble is NO LONGER hidden here:
  // showing/hiding it is driven by AppState in index.js (the OS-level truth of
  // whether the view is really on screen), so a failed showPluginView can't hide
  // the bubble on a stale layout read anymore.
  const autoRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);
  // Deferred so it never blocks the open (or the expand that triggered it).
  const scheduleTitleRefresh = () => {
    if (autoRefreshTimer.current) clearTimeout(autoRefreshTimer.current); // never stack timers across re-entries
    autoRefreshTimer.current = setTimeout(() => {
      if (aliveRef.current) void timed('toc:autoRefresh', autoRefreshTitles, r => `${r.done}/${r.modified} read`).catch(() => {});
    }, 1800);
  };
  useEffect(() => {
    let alive = true;
    aliveRef.current = true;
    const enter = () => {
      markOpen('route');
      // Re-list the folders most likely edited since the last walk BEFORE the blocks
      // read anything (the shared listing cache serves the rest: dirlist.ts).
      Promise.all([timed('config:load', loadConfig, c => `${c.zones.length} blocks`), invalidateHotDirs().catch(() => {})]).then(async ([c]) => {
        if (!alive) return;
        // Register the user's MyStyle font (if any) BEFORE showing the config, so the
        // fontFamily resolves on the first render (RN won't re-resolve a font added later).
        // The clocks' own fonts too.
        const used = new Set([c.font, ...c.zones.map(z => (z.type === 'clock' ? z.font : undefined))].filter((f): f is string => !!f));
        for (const f of used) {
          try {
            await DashboardNative?.registerFont?.(f, fontFamilyFor(f));
          } catch (e) {}
        }
        if (!alive) return;
        setCfg(c);
        setNonce(n => n + 1);
        // Logged once React has committed the dashboard for this entry.
        requestAnimationFrame(() => ready('dashboard rendered', `${c.zones.filter(z => !z.collapsed).length} open blocks`));
        // Keep the shared title cache fresh for Search even when no Contents block
        // is shown: re-read notes modified since the last watermark. Runs only when
        // an expanded block actually needs titles.
        if (c.zones.some(needsTitles)) scheduleTitleRefresh();
      });
    };
    enter();
    const sub = DeviceEventEmitter.addListener('dashboard_route', (r: Route) => {
      if (r === 'dashboard') enter();
    });
    return () => {
      alive = false;
      aliveRef.current = false;
      sub.remove();
      if (autoRefreshTimer.current) clearTimeout(autoRefreshTimer.current);
    };
  }, []);

  const textScale = textScaleOf(cfg);
  const headingScale = headingScaleOf(cfg);
  const fontFamily = cfg?.font ? fontFamilyFor(cfg.font) : undefined;
  const rowK = ROW_FACTOR[cfg?.rows ?? 'normal'];
  const ts = useMemo(
    () => tscale(textScale, headingScale, fontFamily, rowK, cfg?.textWeight ? FONT_WEIGHT[cfg.textWeight] : undefined),
    [textScale, headingScale, fontFamily, rowK, cfg?.textWeight],
  );
  // If the page has both Stars and Keywords, the first scan warms both in one
  // pass (per-file cache) so the second zone's scan is instant.
  const sib = useMemo(
    () =>
      cfg
        ? {
            // Expanded blocks only: a collapsed one doesn't need its half of the pass.
            stars: cfg.zones.some(z => z.type === 'stars' && !z.collapsed),
            keywords: cfg.zones.some(z => z.type === 'keywords' && !z.collapsed),
          }
        : undefined,
    [cfg],
  );
  // The user's corner radius (Look → Corners) for every block frame / button below.
  setCornerRadius(cfg?.corners);
  setBlockGap(cfg?.spacing?.blocks);
  setTitleLook(cfg?.titleWeight ? FONT_WEIGHT[cfg.titleWeight] : undefined, cfg?.titleAlign === 'center');
  setLook(LINE_FACTOR[cfg?.lines ?? 'normal'], cfg?.spacing?.inner, rowK);
  // Look → Spacing: half the column gap on each side of a column (and of the
  // full-width bands, so they line up), and the page's own margin.
  const half = (cfg?.spacing?.columns ?? SPACING_DEFAULTS.columns) / 2;
  const pagePad = cfg?.spacing?.page ?? SPACING_DEFAULTS.page;
  const columns = cfg?.layout.columns ?? 1;
  const vmode = cfg?.layout.vmode ?? 'masonry';
  // Collapse/expand a block (persisted in config so it sticks across opens).
  const toggleCollapse = (i: number) => {
    if (!cfg) return;
    const next = {...cfg, zones: cfg.zones.map((z, k) => (k === i ? {...z, collapsed: !z.collapsed} : z))};
    setCfg(next);
    saveConfig(next);
    // Expanding a block that reads the title database: refresh it now, as an open
    // would have (it was skipped while the block was collapsed).
    if (needsTitles(next.zones[i])) scheduleTitleRefresh();
  };
  // One block. In 'fixed' mode a non-spacer, non-collapsed block gets a set height
  // and scrolls inside; otherwise it takes its natural height.
  const renderZone = (z: DashboardConfig['zones'][number], i: number, cols = columns) => {
    const el = (
      <ZoneView
        zone={z}
        scan={cfg!.scan}
        theme={cfg!.theme}
        ts={ts}
        nonce={nonce}
        sib={sib}
        index={i}
        onToggleCollapse={toggleCollapse}
        showIcons={cfg!.showIcons}
        columns={cols}
      />
    );
    // Fixed mode reserves each block's slot height; INCLUDING when collapsed, so
    // collapsing one block doesn't pull the blocks below it up off the grid.
    if (vmode === 'fixed' && z.type !== 'spacer') {
      return (
        <FixedBlock key={i} height={blockHeightPx(z)}>
          {el}
        </FixedBlock>
      );
    }
    return <View key={i}>{el}</View>;
  };
  const colOf = (z: DashboardConfig['zones'][number]) => Math.max(0, Math.min(columns - 1, z.col ?? 0));
  // Full-width blocks (issue #3): across all columns, above or below the grid, in
  // list order. Meaningless with one column, where every block is full width and
  // keeps its list position.
  const spanOf = (z: DashboardConfig['zones'][number]) => (columns > 1 ? z.span : undefined);
  const band = (where: 'top' | 'bottom') => {
    const list = (cfg?.zones ?? []).map((z, i) => ({z, i})).filter(({z}) => spanOf(z) === where);
    return list.length ? <View style={{paddingHorizontal: half}}>{list.map(({z, i}) => renderZone(z, i, 1))}</View> : null;
  };

  // Header chrome adopts the chosen design + font + text size (same ThemedButton as
  // the in-card Refresh buttons), so it stops looking like a heavy black box.
  const theme = cfg?.theme ?? 'boxed';
  const hbLine = theme === 'gridgray' ? '#888888' : '#000000';
  const ff = fontFamily ? {fontFamily} : null;

  return (
    <View style={[ui.container, {padding: pagePad}]}>
      <View style={ui.header}>
        {/* Configuration pinned far left; the name centred; refresh + fold on the right. */}
        <View style={ui.headerBtns}>
          <ThemedButton theme={theme} s={ts.s} font={fontFamily} label="⚙ Configuration" onPress={() => setRoute('config')} />
        </View>
        <Text style={[ui.title, {fontSize: 22 * ts.hs, color: hbLine, flex: 1, textAlign: 'center'}, ff]} numberOfLines={1}>
          SuperDashboard
        </Text>
        <View style={ui.headerBtns}>
          <ThemedButton theme={theme} s={ts.s} font={fontFamily} label="↻ Refresh all" onPress={() => {
              markOpen('refresh all');
              forgetListings(); // once for all blocks: they then share one fresh walk
              DeviceEventEmitter.emit('dashboard_refresh_all');
            }} />
          <ThemedButton theme={theme} s={ts.s} font={fontFamily} label="⊖ Fold" onPress={() => leavePlugin()} />
        </View>
      </View>
      {!cfg && <Text style={ui.hint}>loading…</Text>}
      {cfg && cfg.zones.length === 0 && (
        <Text style={ui.hint}>No zone. Configure the dashboard via ⚙ Settings.</Text>
      )}
      {cfg && (
        <ScrollView style={{flex: 1}}>
          {band('top')}
          {/* Each column is its own independent vertical stack (heights differ freely). */}
          <View style={ui.zoneGrid}>
            {Array.from({length: columns}).map((_, ci) => (
              <View key={ci} style={[ui.zoneCol, {paddingHorizontal: half}]}>
                {cfg.zones
                  .map((z, i) => ({z, i}))
                  .filter(({z}) => !spanOf(z) && colOf(z) === ci)
                  .map(({z, i}) => renderZone(z, i))}
              </View>
            ))}
          </View>
          {band('bottom')}
        </ScrollView>
      )}
    </View>
  );
}

export default App;
