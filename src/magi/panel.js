// 页面上的 MAGI 面板：输入问题、看三机的表决和理由、填接口设置
import { UNITS } from './engine.js';

const VOTE = { idle: '', thinking: '審議中', approve: '承認', reject: '否定', abstain: '保留', error: '異常' };
const RESULT = { approved: '可決', rejected: '否決', void: '不成立' };

export function initMagiPanel(magi, { gotoMagiView }) {
  const $ = (id) => document.getElementById(id);
  const s = magi.state, cfg = magi.settings;

  // 接口设置：改了就存（只存在这台电脑的浏览器里）
  const fields = [['cfgKey', 'key', 'value'], ['cfgModel', 'model', 'value'], ['cfgEffort', 'effort', 'value'], ['cfgBase', 'baseURL', 'value'], ['cfgSim', 'simulate', 'checked'], ['cfgView', 'autoView', 'checked']];
  for (const [id, key, prop] of fields) {
    $(id)[prop] = cfg[key];
    $(id).addEventListener('change', () => magi.updateSettings({ [key]: prop === 'checked' ? $(id).checked : $(id).value.trim() }));
  }

  const go = () => {
    const q = $('magiQ').value.trim();
    if (!q) { $('magiQ').focus(); return; }
    if (magi.busy) return;
    if (cfg.autoView) gotoMagiView();
    magi.submit(q);
  };
  $('magiGo').onclick = go;
  $('magiStop').onclick = () => magi.abort();
  $('magiClear').onclick = () => magi.reset();        // 结束这次审议：面板里的结果清掉，模型里的 MAGI 画面收起
  $('magiView').onclick = gotoMagiView;
  $('magiQ').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });

  function modeLine() {
    if (cfg.simulate) return '模拟模式：不调接口，三机的回答是预设的示例。';
    const r = s.relay;
    if (!r) return '正在检查接口……';
    if (!r.ok) return '这个页面没有接口中继（要用 npm run dev 启动），目前只能用模拟模式。';
    if (cfg.key) return `接口：Claude API · ${cfg.model || r.defaultModel}（用页面里填的密钥）`;
    if (r.serverKey) return `接口：Claude API · ${cfg.model || r.defaultModel}（用服务器环境里的密钥）`;
    return '还没有配置 API 密钥：在下面的「接口设置」里填写，或者勾选模拟模式。';
  }

  function render() {
    const busy = magi.busy;
    $('magiGo').disabled = busy; $('magiStop').hidden = !busy; $('magiClear').hidden = busy || s.phase === 'idle';
    $('magiMode').textContent = modeLine();
    $('magiOut').hidden = s.phase === 'idle';
    $('magiMotion').textContent = s.motion || (s.phase === 'motion' ? '（正在把问题整理成议案……）' : s.question);
    for (const u of UNITS) {
      const st = s.units[u.id], el = document.querySelector(`.unit[data-u=${u.id}]`);
      el.dataset.s = st.status;
      el.querySelector('em').textContent = VOTE[st.status];
      const p = el.querySelector('p');
      if (st.status === 'error') p.textContent = st.error;
      else if (st.status === 'abstain') p.textContent = '本机没有对这个议案表态（被安全策略拒绝）。';
      else if (st.statement) p.textContent = st.statement;
      else if (st.thinking) p.textContent = '…' + st.thinking.replace(/\s+/g, ' ').slice(-90);
      else p.textContent = '';
      p.style.opacity = st.statement || st.status === 'error' ? 1 : 0.6;
    }
    const R = $('magiResult');
    if (s.phase === 'resolved') {
      const tally = (v) => UNITS.filter((u) => s.units[u.id].status === v).length;
      R.dataset.r = s.result;
      R.innerHTML = '';
      R.append(RESULT[s.result], Object.assign(document.createElement('small'), { textContent: `承認 ${tally('approve')} ／ 否定 ${tally('reject')}${tally('abstain') + tally('error') ? ` ／ 未表态 ${tally('abstain') + tally('error')}` : ''}${s.mode === 'sim' ? ' · 模拟' : s.model ? ' · ' + s.model : ''}` }));
    } else if (s.phase === 'failed') {
      R.dataset.r = 'failed'; R.innerHTML = '';
      R.append('中断', Object.assign(document.createElement('small'), { textContent: s.error?.message || '' }));
    } else { R.dataset.r = ''; R.textContent = s.phase === 'motion' ? '提訴中' : '審議中'; }
    $('cfgNote').textContent = '密钥只保存在这台电脑的浏览器里，提问时经由本机的开发服务器发给接口。'
      + (s.relay?.ok ? (s.relay.serverKey ? '服务器环境里已经配置了密钥，这里可以留空。' : '也可以不在这里填，改在项目根目录的 .env.local 里写 ANTHROPIC_API_KEY。') : '')
      + '型号留空时用 claude-opus-5-5；模型因安全策略拒答时，会自动换用 Anthropic 推荐的替代型号重试。';
  }
  magi.subscribe(render);
  render();
  magi.checkRelay();
}
