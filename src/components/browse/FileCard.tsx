/**
 * The file browser's entry as a card (Music Library in its grid view, after volumio-files-*.html):
 * a folder's cover (or a glyph in a 60px box where it has none), the name on up to two lines, the
 * artist under a track's. A track's card is a shade quieter than a folder's. Opened or played by a
 * tap; the playing track toggles. The ⋯ menu is the row's (play next, add to a playlist, pin…): on the
 * card's right end, over the cover's corner where the card is a tile (the phone).
 */
import { useEffect, useState } from 'react';
import type { BrowseItem } from '../../core/store/browse';
import { albumart } from '../../core/api';
import { isRealArt } from '../../core/folderArt';
import { usePlayer } from '../../core/store/player';
import Icon from '../Icon';
import ItemMenu from './ItemMenu';
import * as A from '../../core/browseActions';

/** the Music Library tree (NAS, USB, internal storage and the folders inside): the one place drawn as file cards */
export const isFileBrowser = (request: BrowseItem | null | undefined) => /^music-library(\/|$)/.test(String((request || {}).uri || ''));

const glyphOf = (item: BrowseItem): string => {
  const icon = item.icon || A.iconOfArt(item.albumart);   // NAS and USB name theirs in the placeholder's address
  if (icon) { return A.faIcon(icon); }
  if (item.type === 'song') { return 'music_note'; }
  return 'folder';
};

export default function FileCard({ item, list, listIndex, itemIndex, hidden, order, playing, paused }: { item: BrowseItem; list: BrowseItem[]; listIndex: number; itemIndex: number; hidden?: boolean; order?: number; playing?: boolean; paused?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);   // the card is raised over its later siblings while its menu is open
  const file = item.type === 'song';
  const current = (playing || paused) && file;
  // a folder's own cover (volumio-files-folder-2.html): the glyph until the art server confirms a real picture at the
  // address (without a cover it answers with its icon, see folderArt.ts), and the glyph again if the picture fails
  const [failed, setFailed] = useState(false);
  const [real, setReal] = useState(false);
  const src = !file && item.albumart && !A.iconOfArt(item.albumart) ? albumart(item.albumart) : '';
  useEffect(() => { let alive = true; setReal(false); if (src) { isRealArt(src).then(ok => { if (alive) { setReal(ok); } }); } return () => { alive = false; }; }, [src]);
  const thumb = src && real && !failed ? src : '';
  const click = () => { if (current) { usePlayer.getState().togglePlay(); } else { A.clickListItem(item, list, itemIndex); } };
  return (
    <div role="button" tabIndex={0} className={'aw-fcard' + (file ? ' aw-fcard--file' : '') + (thumb ? ' aw-fcard--art' : '') + (current ? ' aw-playing' : '') + (hidden ? ' aw-hidden' : '') + (menuOpen ? ' is-menu-open' : '')} style={order ? { order } : undefined} onClick={click} data-uri={String(item.uri || '')}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); click(); } }}>
      {thumb ? <img className="aw-fcard__thumb" src={thumb} alt="" loading="lazy" onError={() => setFailed(true)} /> : <span className="aw-fcard__glyph"><Icon name={glyphOf(item)} /></span>}
      <span className="aw-fcard__text">
        <span className="aw-fcard__name">{item.title || item.name || ''}</span>
        {file && item.artist ? <span className="aw-fcard__sub">{item.artist}</span> : null}
      </span>
      {A.showHamburgerMenu(item) ? <span className="aw-fcard__menu"><ItemMenu item={item} id={`hamburgerMenuBtn-${listIndex}-${itemIndex}`} onOpenChange={setMenuOpen} /></span> : null}
    </div>
  );
}
