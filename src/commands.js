import { SlashCommandBuilder } from 'discord.js';

export const commands = [
  new SlashCommandBuilder().setName('play').setDescription('유튜브 링크 또는 검색어로 음악을 추가합니다')
    .addStringOption(o => o.setName('query').setDescription('유튜브 영상 링크 또는 검색어').setRequired(true).setMaxLength(300)),
  ...Object.entries({ queue: '현재 곡과 대기열 보기', pause: '일시정지', resume: '재생 재개',
    skip: '현재 곡 건너뛰기', stop: '대기열을 지우고 퇴장', quality: '현재 출력 음질 확인',
  }).map(([name, description]) => new SlashCommandBuilder().setName(name).setDescription(description)),
].map(c => c.setDMPermission(false).toJSON());
