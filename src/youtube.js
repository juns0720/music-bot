const hosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);

export function youtubeInput(raw) {
  const input = raw.trim();
  if (!input || input.length > 300) throw new Error('검색어 또는 유튜브 링크를 1~300자로 입력하세요.');
  if (/^https?:\/\//i.test(input)) {
    const url = new URL(input);
    if (!hosts.has(url.hostname) || url.username || url.password || url.port) {
      throw new Error('유튜브 영상 링크만 지원합니다.');
    }
    const id = url.hostname === 'youtu.be' ? url.pathname.slice(1).split('/')[0]
      : url.pathname === '/watch' ? url.searchParams.get('v')
      : /^\/(shorts|live)\//.test(url.pathname) ? url.pathname.split('/')[2] : null;
    if (!id || !/^[\w-]{11}$/.test(id)) throw new Error('재생목록 대신 개별 영상 링크를 입력하세요.');
    return `https://www.youtube.com/watch?v=${id}`;
  }
  if (/^[a-z][\w+.-]*:/i.test(input) || input.startsWith('-') || input.startsWith('//')) {
    throw new Error('검색어나 https 유튜브 영상 링크를 입력하세요.');
  }
  return `ytsearch1:${input}`;
}

export function trackFromInfo(info, requester) {
  const item = info.entries?.find(Boolean) || info;
  if (!/^[\w-]{11}$/.test(item.id || '')) throw new Error('유튜브 검색 결과가 없습니다.');
  if (item.is_live || item.live_status === 'is_upcoming') throw new Error('실시간 방송은 지원하지 않습니다.');
  return {
    title: String(item.title || '제목 없음').replace(/[\r\n]/g, ' ').slice(0, 160),
    url: `https://www.youtube.com/watch?v=${item.id}`,
    duration: Number(item.duration) || 0,
    requester,
  };
}

export function outputBitrate(requested, channelBitrate) {
  return Math.max(8000, Math.min(requested, channelBitrate || 64000, 384000));
}
