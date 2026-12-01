/** The page's lists in #browse-page: a grid of tiles or a list of rows per source, filtered, ordered, marked. */
import { useMemo, type ReactNode } from 'react';
import type { BrowseList, BrowseItem } from '../../core/store/browse';
import { useBrowse, normUri } from '../../core/store/browse';
import { usePlayer } from '../../core/store/player';
import MusicCard from './MusicCard';
import MusicRow from './MusicRow';
import FileCard, { isFileBrowser } from './FileCard';
import { artistLists, norm } from './ArtistHead';
import VirtualItems, { VIRTUAL_FROM } from './VirtualItems';
import Icon from '../Icon';
import { albumart } from '../../core/api';
import * as A from '../../core/browseActions';

// a list of a service's own links (My playlists, My albums…): drawn as cards, not covers
export const isMoreItem = (it: BrowseItem) => !!it && !it.albumart && /^show more/i.test(String(it.title || it.name || ''));
const LINK_TYPES = ['streaming-category', 'spotify-category', 'radio-category', 'mywebradio-category', 'radio-favourites', 'item-no-menu'];   // a service's own doors: Tidal's and Spotify's collection, Radio's directory, SoundCloud's Welcome
const isLinkList = (items: BrowseItem[]) => items.length > 0 && items.every(i => i && LINK_TYPES.indexOf(String(i.type)) > -1);

export interface ListsProps { lists: BrowseList[]; filter: string; sortDesc: boolean; isArtist: boolean; artistsPage: boolean; serviceSearch: boolean; activeMenu: string | null; onMenuOpen: (key: string, open: boolean) => void; base?: number }

export default function BrowseLists({ lists, filter, sortDesc, isArtist, artistsPage, serviceSearch, activeMenu, onMenuOpen, base }: ListsProps) {
  const at = base || 0;   // the lists' place among the page's (the search page draws them shelf by shelf): keys and ids stay distinct
  const gridFor = useBrowse(s => s.gridFor);
  useBrowse(s => s.showGridView); useBrowse(s => s.showGridViewTracks);   // a change of either redraws
  const fav = useBrowse(s => s.favourites);
  // a service's "Show more…" at the end of a list (Tidal's landing) is a way on, not one of the list's items: the count leaves it out
  const shown = (items: BrowseItem[]) => items.filter(i => !isMoreItem(i)).length;
  const st = usePlayer(s => s.state);
  const playingUri = normUri(st && st.uri);
  const paused = (st && st.status) !== 'play';
  const q = serviceSearch ? '' : norm(filter).trim();
  // on an album's or a playlist's page every row carries the album's name: the filter looks at the titles and the artists only
  const onAlbumPage = useBrowse(s => !!s.info);
  // the Music Library tree: its grid is cards, not covers. Asked of the page the lists came with (the trail's last), not of the
  // request: while the next page loads the request is already the new one, and the old lists would be drawn its way
  const fileCards = useBrowse(s => { const top = s.trail[s.trail.length - 1]; return isFileBrowser(top && top.lists === s.lists ? top : s.request); });
  const matches = (it: BrowseItem, q: string) => [it.title || it.name, it.artist, onAlbumPage ? '' : it.album].some(f => norm(f).indexOf(q) > -1);
  const albumsIdx = isArtist ? artistLists(lists, 'albums').map(x => x.i) : [];
  const songsIdx = isArtist ? artistLists(lists, 'songs').map(x => x.i) : [];
  // Z–A: rank every node on the page by its normalised title (the backend order is case-sensitive)
  let rank: Record<string, number> | null = null;
  if (sortDesc) {
    const all: { key: string; t: string }[] = [];
    lists.forEach((l, li) => { if (albumsIdx.indexOf(li) > -1) { return; } (l.items || []).forEach((it, ii) => all.push({ key: li + ':' + ii, t: norm(it.title || it.name) })); });
    all.sort((a, b) => b.t.localeCompare(a.t));
    rank = {}; all.forEach((x, i) => { rank![x.key] = i + 1; });
  }
  const cell = (li: number, ii: number, items: BrowseItem[], asGrid: boolean, hidden: boolean, order: number | undefined) => {
    const item = items[ii], key = (at + li) + ':' + ii;
    // React's key carries the uri too: the next page's item at the same place is a new tile, not this one with its picture
    // (an <img> keeps the old picture until the new one is in) and its counts under another name
    const rk = key + '|' + String(item.uri || '');
    const u = normUri(item.uri);
    const playing = !!playingUri && u === playingUri;
    if (asGrid && fileCards) { return <FileCard key={rk} item={item} list={items} listIndex={at + li} itemIndex={ii} hidden={hidden} order={order} playing={playing} paused={playing && paused} />; }
    return asGrid
      ? <MusicCard key={rk} item={item} list={items} listIndex={at + li} itemIndex={ii} hidden={hidden} order={order} artistCounts={artistsPage} onMenuOpen={(o) => onMenuOpen(key, o)} />
      : <MusicRow key={rk} item={item} list={items} listIndex={at + li} itemIndex={ii} hidden={hidden} order={order} playing={playing} paused={playing && paused} fav={!!fav[u]} active={activeMenu === key} onMenuOpen={(o) => onMenuOpen(key, o)} />;
  };
  return (
    <>
      {lists.map((list, li) => {
        const asGrid = gridFor(list);
        const items = list.items || [];
        const cls = isArtist ? (albumsIdx.indexOf(li) > -1 ? ' aw-artist-albums' : songsIdx.indexOf(li) > -1 ? ' aw-artist-tracks' : '') : '';
        if (isLinkList(items)) {
          return (
            <div className={'main__source' + cls} key={at + li}>
              <h3 className={'main__source__title panel-title' + (!list.title ? ' hidden' : '')}>{list.title || ''}<span className="main__source__count">{shown(items)}</span></h3>
              <div className="aw-linkcards">
                {items.map((it, ii) => (
                  <button type="button" className="aw-linkcard" key={ii} onClick={() => A.clickListItem(it, items, ii)}>
                    <span className="aw-linkcard__glyph">{it.albumart ? <img src={albumart(it.albumart)} alt="" /> : <Icon name={A.faIcon(it.icon) || 'folder'} />}</span>
                    <span className="aw-linkcard__name">{it.title || it.name}</span>
                    <Icon name="chevron_right" className="aw-linkcard__chev" />
                  </button>
                ))}
              </div>
            </div>
          );
        }
        return (
          <div className={'main__source' + cls} key={at + li}>
            <h3 className={'main__source__title panel-title' + (!list.title ? ' hidden' : '')}>{list.title || ''}{list.title ? <span className="main__source__count">{shown(items)}</span> : null}</h3>
            {!isArtist && items.length > VIRTUAL_FROM && typeof (list as any).awLimit !== 'number'   /* a search shelf cut to its first few is drawn whole: the long list knows no limit */
              ? <LongList items={items} grid={asGrid} cards={fileCards} q={(list as any).awNoFilter ? '' : q} sortDesc={sortDesc} matches={matches} cell={(ii) => cell(li, ii, items, asGrid, false, undefined)} />
              : (
                <div className={asGrid ? (fileCards ? 'aw-fcards' : 'main__row') : 'main__list'}>
                  {items.map((item, ii) => {
                    const key = li + ':' + ii;
                    const limit = (list as any).awLimit;   // the search page's shelves: the first few, the rest behind "Show all"
                    const hidden = (!!q && !(list as any).awNoFilter && !matches(item, q)) || (typeof limit === 'number' && ii >= limit);
                    return cell(li, ii, items, asGrid, hidden, rank ? rank[key] : undefined);
                  })}
                  {asGrid && !fileCards ? placeholders : null}
                  {items.length === 0 ? <h3 className="text-center panel-title">No items</h3> : null}
                </div>
              )}
          </div>
        );
      })}
    </>
  );
}

const placeholders = Array.from({ length: 6 }, (_, i) => <div key={'p' + i} className="music-card__wrapper placeholder-wrapper" />);
const titleOf = (it: BrowseItem) => norm(it.title || it.name);

/* a long list: filtered and ordered in the data (the tiles off screen are not in the page to hide or reorder), drawn a window at a time */
function LongList({ items, grid, cards, q, sortDesc, matches, cell }: { items: BrowseItem[]; grid: boolean; cards?: boolean; q: string; sortDesc: boolean; matches: (it: BrowseItem, q: string) => boolean; cell: (ii: number) => ReactNode }) {
  const view = useMemo(() => {
    let v = items.map((_, i) => i);
    if (q) { v = v.filter(i => matches(items[i], q)); }
    if (sortDesc) { const t = v.map(i => titleOf(items[i])); v = v.map((i, k) => [i, k]).sort((a, b) => t[b[1]].localeCompare(t[a[1]])).map(x => x[0]); }
    return v;
  }, [items, q, sortDesc]); // eslint-disable-line react-hooks/exhaustive-deps
  return <VirtualItems className={grid ? (cards ? 'aw-fcards' : 'main__row') : 'main__list'} grid={grid} count={view.length} render={(i) => cell(view[i])} tail={grid && !cards ? placeholders : null} letterOf={(i) => titleOf(items[view[i]]).charAt(0).toUpperCase()} />;
}
