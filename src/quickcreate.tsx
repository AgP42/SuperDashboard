/**
 * Quick create block body: one button per preset, and the confirmation that
 * proposes the name and folder before a note or document is made.
 *
 * E-ink: nothing is read when the dashboard opens. The confirmation checks
 * whether the name is taken when it opens, when the folder changes and when the
 * name is committed, never per keystroke.
 */
import React, {useEffect, useState} from 'react';
import {Modal, NativeModules, ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';

import {CREATE_LABELS, CreateDisplay, CreatePreset} from './config';
import {createDrawing, createFile, extOf, fileExists, presetFolder, presetName} from './create';
import {fillName} from './dates';
import {ui} from './ui';

const {DashboardNative} = NativeModules;
const ROOT = '/storage/emulated/0';
const short = (p: string) => p.replace(ROOT + '/', '');

export function QuickCreateButtons({presets, display, s, font}: {presets: CreatePreset[]; display: CreateDisplay; s: number; font?: string}) {
  const [confirm, setConfirm] = useState<CreatePreset | null>(null);
  const [busy, setBusy] = useState(false);
  const ff = font ? {fontFamily: font} : null;

  const tap = async (p: CreatePreset) => {
    if (busy) return;
    if (p.kind !== 'drawing' && p.ask !== false) {
      setConfirm(p);
      return;
    }
    setBusy(true);
    try {
      if (p.kind === 'drawing') await createDrawing(p);
      else {
        const d = new Date();
        await createFile(p, presetFolder(p, d), presetName(p, d));
      }
    } finally {
      setBusy(false);
    }
  };

  if (presets.length === 0) return <Text style={ui.empty}>(no button yet: add one in the settings)</Text>;
  const tile = Math.round(88 * s);
  return (
    <View>
      <View style={display === 'list' ? undefined : ui.itemsWrap}>
        {presets.map((p, i) => {
          // A button cleared of both label and icon would be a blank box.
          const label = p.label || (p.icon ? '' : CREATE_LABELS[p.kind]);
          if (display === 'icons') {
            return (
              <TouchableOpacity
                key={i}
                onPress={() => void tap(p)}
                style={{width: tile, minHeight: tile, borderWidth: 1.5, borderColor: '#000000', borderRadius: 8, marginRight: 8 * s, marginBottom: 8 * s, alignItems: 'center', justifyContent: 'center', padding: 4 * s}}>
                {p.icon ? <Text style={[{fontSize: 30 * s, color: '#000000'}, ff]}>{p.icon}</Text> : null}
                {label ? (
                  <Text style={[{fontSize: 12 * s, color: '#000000', textAlign: 'center', marginTop: 2 * s}, ff]} numberOfLines={2}>
                    {label}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          }
          if (display === 'inline') {
            return (
              <TouchableOpacity key={i} onPress={() => void tap(p)}>
                <Text style={[ui.appTile, {fontSize: 14 * s, paddingVertical: 6 * s}, ff]}>
                  {p.icon && label ? p.icon + ' ' : p.icon}
                  {label}
                </Text>
              </TouchableOpacity>
            );
          }
          return (
            <TouchableOpacity key={i} onPress={() => void tap(p)} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 6 * s}}>
              <Text style={[{fontSize: 18 * s, color: '#000000', width: 28 * s}, ff]}>{p.icon}</Text>
              <Text style={[{fontSize: 14 * s, color: '#000000', fontWeight: '600'}, ff]}>{label}</Text>
              <Text style={[{fontSize: 11 * s, color: '#666666', marginLeft: 8 * s, flex: 1}, ff]} numberOfLines={1}>
                {short(p.folder)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {confirm && <CreateConfirm preset={confirm} font={font} onClose={() => setConfirm(null)} />}
    </View>
  );
}

/** The confirmation: name (editable), folder (with Change folder), Create. */
function CreateConfirm({preset: p, font, onClose}: {preset: CreatePreset; font?: string; onClose: () => void}) {
  const ff = font ? {fontFamily: font} : null;
  const [now] = useState(() => new Date());
  const [folder, setFolder] = useState(() => presetFolder(p, now));
  const [name, setName] = useState(() => presetName(p, now));
  const [edited, setEdited] = useState(false);
  const [exists, setExists] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const ext = extOf(p);
  const finalName = () => fillName(name, now, undefined, folder);

  const check = (f: string, n: string) => {
    fileExists(`${f}/${fillName(n, now, undefined, f)}${ext}`).then(setExists);
  };
  useEffect(() => check(folder, name), [folder]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickFolder = (f: string) => {
    setFolder(f);
    setBrowsing(false);
    // {folder} follows the folder picked here, unless the name was typed by hand.
    if (!edited) setName(presetName(p, now, undefined, f));
  };

  const go = async () => {
    if (busy) return;
    setBusy(true);
    const n = finalName();
    onClose();
    await createFile(p, folder, n);
  };

  const openInstead = exists && (p.ifExists ?? 'open') === 'open';
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <TouchableOpacity style={ui.modalScrim} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={ui.modalCard}>
          <Text style={[ui.modalTitle, ff]}>
            {p.icon ? p.icon + ' ' : ''}
            {p.label}
          </Text>
          {browsing ? (
            <FolderBrowser start={folder} font={font} onPick={pickFolder} onCancel={() => setBrowsing(false)} />
          ) : (
            <View>
              <Text style={[ui.zoneMeta, ff]}>Name</Text>
              <TextInput
                style={[ui.titleInput, ff, {marginTop: 4, marginBottom: 10}]}
                value={name}
                onChangeText={t => {
                  setName(t);
                  setEdited(true);
                }}
                onEndEditing={() => check(folder, name)}
                selectTextOnFocus
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
              />
              <Text style={[ui.zoneMeta, ff]}>Folder</Text>
              <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4, marginBottom: 12}}>
                <Text style={[ui.listItem, ff, {flexShrink: 1, marginRight: 10}]}>📁 {short(folder)}</Text>
                <TouchableOpacity onPress={() => setBrowsing(true)}>
                  <Text style={[ui.clipAdd, ff]}>Change folder</Text>
                </TouchableOpacity>
              </View>
              {openInstead && <Text style={[ui.zoneMeta, ff, {marginBottom: 8}]}>A file with this name is already there.</Text>}
              <View style={{flexDirection: 'row', justifyContent: 'flex-end'}}>
                <TouchableOpacity style={ui.navBtn} onPress={onClose}>
                  <Text style={[ui.navBtnText, ff]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[ui.navBtn, ui.navBtnPri]} onPress={() => void go()} disabled={busy}>
                  <Text style={[ui.navBtnText, ui.navBtnTextPri, ff]}>{openInstead ? 'Open it' : 'Create'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

/** Pick a folder for this one file: open folders, go up, "Use this folder". */
function FolderBrowser({start, font, onPick, onCancel}: {start: string; font?: string; onPick: (f: string) => void; onCancel: () => void}) {
  const ff = font ? {fontFamily: font} : null;
  const [dir, setDir] = useState(start);
  const [dirs, setDirs] = useState<{name: string; path: string}[] | null>(null);
  useEffect(() => {
    let alive = true;
    setDirs(null);
    (async () => {
      let list: any[] = [];
      try {
        list = (await DashboardNative.listDir(dir)) ?? [];
      } catch {
        /* a month folder not made yet: shown empty */
      }
      if (alive)
        setDirs(
          list
            .filter(e => e.isDir && !e.name.startsWith('.'))
            .map(e => ({name: e.name, path: e.path}))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
    })();
    return () => {
      alive = false;
    };
  }, [dir]);
  // ⬆ stops at the root of the volume the folder is on: internal storage, or an
  // SD card (/storage/ABCD-1234), whose path is shorter than ROOT.
  const volume = dir === ROOT || dir.startsWith(ROOT + '/') ? ROOT : dir.split('/').slice(0, 3).join('/');
  const up = dir.length > volume.length ? dir.substring(0, dir.lastIndexOf('/')) : null;
  return (
    <View>
      <Text style={[ui.listItem, ff, {fontWeight: '600'}]}>📁 {short(dir) || 'Internal storage'}</Text>
      <ScrollView style={{maxHeight: 360, borderWidth: 1, borderColor: '#000000', marginVertical: 8}}>
        {up && (
          <TouchableOpacity style={ui.pickerRow} onPress={() => setDir(up)}>
            <Text style={[ui.pickerRowText, ff]}>⬆ ..</Text>
          </TouchableOpacity>
        )}
        {dirs === null && <Text style={[ui.empty, ff, {padding: 10}]}>…</Text>}
        {dirs?.length === 0 && <Text style={[ui.empty, ff, {padding: 10}]}>(no sub-folder)</Text>}
        {dirs?.map(d => (
          <TouchableOpacity key={d.path} style={ui.pickerRow} onPress={() => setDir(d.path)}>
            <Text style={[ui.pickerRowText, ff]}>📁 {d.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={{flexDirection: 'row', justifyContent: 'flex-end'}}>
        <TouchableOpacity style={ui.navBtn} onPress={onCancel}>
          <Text style={[ui.navBtnText, ff]}>Back</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[ui.navBtn, ui.navBtnPri]} onPress={() => onPick(dir)}>
          <Text style={[ui.navBtnText, ui.navBtnTextPri, ff]}>Use this folder</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
