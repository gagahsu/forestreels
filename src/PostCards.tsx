import React from 'react';
import { AbsoluteFill, Img, random, staticFile } from 'remotion';
import { T, charOf } from './theme';
import { RoughMark } from './components/Rough';

/** 每週的圖文貼文（1080×1350，4:5），資料在 data/posts/<貼文>.json，用 scripts/render-post.mjs 輸出。
 *  - coloring（週三，中文）：兩集各一張著色畫。線稿是使用者用 AI 生成的圖，放在 public/coloring/。
 *  - vocab（週六，英文）：封面＋每集一張單字卡（5–8 個關鍵單字＋中文意思＋故事裡的例句）。 */
export const POST_W = 1080, POST_H = 1350;

export type ColoringPost = {
  type: 'coloring';
  pages: { no: number; question: string; image: string }[];   // image：public/ 底下的相對路徑
};
export type VocabPost = {
  type: 'vocab';
  episodes: { no: number; question: string; words: { word: string; zh: string; example: string }[] }[];
};
export type Post = (ColoringPost | VocabPost) & { caption?: string };
export type PostProps = { post: Post; page: number };

/** 貼文有幾張：著色畫一集一張；單字卡是封面＋一集一張 */
export const postPages = (post: Post) => (post.type === 'coloring' ? post.pages.length : 1 + post.episodes.length);

const Sky: React.FC = () => (
  <AbsoluteFill style={{ background: `linear-gradient(${T.sky}, ${T.skyLow})` }}>
    {Array.from({ length: 36 }, (_, i) => (
      <div key={i} style={{ position: 'absolute', left: random(`px${i}`) * POST_W, top: random(`py${i}`) * POST_H, width: 5, height: 5, borderRadius: 3, background: '#fff', opacity: 0.25 + 0.5 * random(`po${i}`) }} />
    ))}
  </AbsoluteFill>
);

const Badge: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: 'absolute', top: 52, right: 56, background: T.cream, color: T.ink, fontSize: 26, fontWeight: 900, padding: '6px 16px', borderRadius: 12 }}>{children}</div>
);

/** 著色畫：上面是集數和問題，下面一大張白紙放線稿 */
const Coloring: React.FC<{ p: ColoringPost['pages'][number]; page: number; total: number }> = ({ p, page, total }) => (
  <AbsoluteFill style={{ fontFamily: T.font, color: T.cream }}>
    <Sky />
    <div style={{ position: 'absolute', top: 56, left: 64, fontSize: 34, fontWeight: 900, letterSpacing: 3 }}>🖍️ {T.brand}｜第 {p.no} 集</div>
    {/* 線稿是 AI 生成的圖，跟 Reel 的「AI 配音」一樣標示 */}
    <Badge>AI 繪圖</Badge>
    <div style={{ position: 'absolute', top: 128, left: 64, right: 64, color: T.yellow, fontSize: 52, fontWeight: 900, lineHeight: 1.3 }}>{p.question}</div>
    <div style={{ position: 'absolute', top: 230, left: 56, right: 56, bottom: 110, background: '#fff', borderRadius: 24, padding: 28, boxShadow: '0 8px 30px #0006' }}>
      <Img src={staticFile(p.image)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
    <div style={{ position: 'absolute', bottom: 40, left: 64, fontSize: 30, opacity: 0.85 }}>存下來印出來，陪孩子一起塗顏色</div>
    <div style={{ position: 'absolute', bottom: 40, right: 64, fontSize: 28, opacity: 0.6 }}>{page} / {total}</div>
  </AbsoluteFill>
);

/** 著色畫的 A4 列印版（給家長下載或 ibon 列印）：白底、不放深色背景省墨，一集一頁。
 *  尺寸用 CSS 的 A4（96 dpi 換算 794×1123），render-post.mjs 輸出成 PDF，線稿保持原圖解析度。 */
export const PRINT_W = 794, PRINT_H = 1123;
export type PrintProps = { p: ColoringPost['pages'][number] };

export const ColoringPrint: React.FC<PrintProps> = ({ p }) => (
  <AbsoluteFill style={{ background: '#fff', fontFamily: T.font, color: '#555', padding: '12mm 12mm 10mm', display: 'flex', flexDirection: 'column' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 15 }}>
      <div><b style={{ color: '#333' }}>{T.brand}｜第 {p.no} 集</b>　{p.question}</div>
      <div>名字：＿＿＿＿＿＿</div>
    </div>
    <div style={{ flex: 1, minHeight: 0, margin: '6mm 0' }}>
      <Img src={staticFile(p.image)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#888' }}>
      <div>著色畫由 AI 生成・歡迎自由列印、分享</div>
      <div>🎧 podcast「{T.brand}」・IG @whyforest.tw</div>
    </div>
  </AbsoluteFill>
);

/** 單字的 A4 學習單（列印版，一集一頁）：連連看、描一描、填填看、畫畫看。
 *  題目全部從單字表自動出，不另外挑字：
 *  - 描一描：沒有空格的單字裡最短的 4 個（小孩好寫）
 *  - 填填看：例句裡完整出現那個字的（following 不算 follow），先挑沒描過的，最多 4 題
 *  - 連連看的中文順序用固定種子打亂，確保每一行都不是同一列的答案 */
export type VocabPrintProps = { e: VocabPost['episodes'][number] };
type Word = VocabPost['episodes'][number]['words'][number];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (w: string) => new RegExp(`\\b${escapeRe(w)}\\b`, 'i');

const shuffled = <X,>(xs: X[], seed: string) => {
  for (let k = 0; k < 50; k++) {
    const order = xs.map((x, i) => ({ x, i, r: random(`${seed}-${k}-${i}`) })).sort((a, b) => a.r - b.r);
    if (xs.length < 2 || order.every((o, j) => o.i !== j)) return order.map((o) => o.x);
  }
  return [...xs.slice(1), xs[0]];
};

export const vocabWorksheet = (e: VocabPrintProps['e']) => {
  const trace = e.words.filter((w) => !w.word.includes(' ')).map((w, i) => ({ w, i }))
    .sort((a, b) => a.w.word.length - b.w.word.length || a.i - b.i).slice(0, 4).map((o) => o.w);
  const fillable = e.words.filter((w) => wordRe(w.word).test(w.example) && w.example.trim().toLowerCase() !== w.word.toLowerCase() + '?');
  const fill = [...fillable.filter((w) => !trace.includes(w)), ...fillable.filter((w) => trace.includes(w))].slice(0, 4);
  return { trace, fill, zh: shuffled(e.words.map((w) => w.zh), `match${e.no}`), bank: shuffled(fill.map((w) => w.word), `bank${e.no}`) };
};

const Section: React.FC<{ n: number; en: string; zh: string; hint?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ n, en, zh, hint, children, style }) => (
  <div style={{ marginTop: '5mm', ...style }}>
    <div style={{ fontSize: 17, fontWeight: 900, color: '#333', marginBottom: '2.5mm' }}>
      <span style={{ display: 'inline-block', width: 26, height: 26, lineHeight: '26px', textAlign: 'center', borderRadius: 13, border: '2px solid #333', fontSize: 15, marginRight: 8 }}>{n}</span>
      {en} <span style={{ fontWeight: 700 }}>{zh}</span>
      {hint && <span style={{ fontSize: 12, fontWeight: 400, color: '#888', marginLeft: 10 }}>{hint}</span>}
    </div>
    {children}
  </div>
);

const Blank: React.FC<{ w: Word }> = ({ w }) => {
  const m = w.example.match(wordRe(w.word))!;
  const at = m.index!;
  return (
    <>
      {w.example.slice(0, at)}
      <span style={{ display: 'inline-block', width: Math.max(90, w.word.length * 13), borderBottom: '1.5px solid #555', margin: '0 4px' }}>&nbsp;</span>
      {w.example.slice(at + m[0].length)}
    </>
  );
};

const TRACE_SIZE = 42, TRACE_BASE = -2;   // 字級讓小寫字母剛好到中虛線；TRACE_BASE 讓基線落在實線上

export const VocabPrint: React.FC<VocabPrintProps> = ({ e }) => {
  const { trace, fill, zh, bank } = vocabWorksheet(e);
  const guide = '1px dashed #bbb';
  return (
    <AbsoluteFill style={{ background: '#fff', fontFamily: T.font, color: '#444', padding: '11mm 13mm 9mm', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Img src={staticFile('characters/lili.png')} style={{ width: 54, height: 54, borderRadius: 27, objectFit: 'cover' }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: '#888', letterSpacing: 1 }}>Why Forest｜Episode {e.no}・Words from the Story 單字學習單</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#333' }}>{e.question}</div>
        </div>
        <div style={{ fontSize: 15, alignSelf: 'flex-end' }}>Name 名字：＿＿＿＿＿＿</div>
      </div>
      <div style={{ borderTop: '2px solid #333', marginTop: '3mm' }} />

      <Section n={1} en="Match" zh="連連看" hint="把英文和中文連起來">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '0 8mm' }}>
          {e.words.map((w, i) => (
            <div key={w.word} style={{ display: 'flex', alignItems: 'center', fontSize: 19, height: 28 }}>
              <div style={{ width: 210, textAlign: 'right', fontWeight: 700, color: '#333' }}>{w.word}</div>
              <div style={{ width: 9, height: 9, borderRadius: 5, background: '#333', margin: '0 0 0 12px' }} />
              <div style={{ flex: 1 }} />
              <div style={{ width: 9, height: 9, borderRadius: 5, background: '#333', margin: '0 12px 0 0' }} />
              <div style={{ width: 150 }}>{zh[i]}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section n={2} en="Trace & Write" zh="描一描、寫一寫" hint="先描灰色的字，再自己寫一次">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '8mm', rowGap: '3mm' }}>
          {trace.map((w) => (
            // 四線格：上虛線＝字母頂、中虛線＝小寫字母高度（x-height）、實線＝基線，字的位置照 Noto Sans 的比例調過
            <div key={w.word} style={{ height: 56, borderTop: guide, borderBottom: '1.5px solid #888', position: 'relative' }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 28, borderTop: guide }} />
              <div style={{ position: 'absolute', left: 6, bottom: TRACE_BASE, fontSize: TRACE_SIZE, lineHeight: 1, color: '#c4c4c4', fontWeight: 400, letterSpacing: 2 }}>{w.word}</div>
              <div style={{ position: 'absolute', right: 2, top: 2, fontSize: 12, color: '#999' }}>{w.zh}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section n={3} en="Fill in" zh="填填看" hint="故事裡的句子，從框框裡選一個字">
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', border: '1.5px solid #999', borderRadius: 10, padding: '6px 10px', marginBottom: '3mm', fontSize: 17, fontWeight: 700, color: '#333' }}>
          {bank.map((b) => <span key={b}>{b}</span>)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 18, paddingLeft: '4mm' }}>
          {fill.map((w, i) => <div key={w.word}>{i + 1}. <Blank w={w} /></div>)}
        </div>
      </Section>

      <Section n={4} en="Draw" zh="畫畫看" hint="畫出你最喜歡的一個單字" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ flex: 1, border: '2px dashed #bbb', borderRadius: 14 }} />
      </Section>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#999', marginTop: '3mm' }}>
        <div>填填看答案：{fill.map((w, i) => `${i + 1}. ${w.word}`).join('　')}</div>
        <div>🎧 [EN] Why Forest 第 {e.no} 集・歡迎自由列印、分享・IG @whyforest.tw</div>
      </div>
    </AbsoluteFill>
  );
};

const Avatar: React.FC<{ name: string; size: number }> = ({ name, size }) => {
  const c = charOf(name);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <div style={{ position: 'absolute', inset: size * 0.07, borderRadius: '50%', background: c.color, overflow: 'hidden' }}>
        {c.img && <Img src={staticFile(c.img)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
      <RoughMark w={size} h={size} color={T.cream} sw={4} seed={name.length} dur={1} start={-1} style={{ left: 0, top: 0 }} />
    </div>
  );
};

/** 單字卡封面 */
const VocabCover: React.FC<{ post: VocabPost; total: number }> = ({ post, total }) => (
  <AbsoluteFill style={{ fontFamily: T.font, color: T.cream, textAlign: 'center' }}>
    <Sky />
    <div style={{ position: 'absolute', top: 56, left: 64, fontSize: 34, fontWeight: 900, letterSpacing: 2 }}>🌙 Why Forest</div>
    <div style={{ position: 'absolute', top: 260, width: '100%', fontSize: 40, fontWeight: 700, opacity: 0.85 }}>英文睡前故事裡的單字</div>
    <div style={{ position: 'absolute', top: 330, left: 60, right: 60, color: T.yellow, fontSize: 104, fontWeight: 900, lineHeight: 1.15 }}>Words from<br />the Story</div>
    <div style={{ position: 'absolute', top: 640, left: 80, right: 80, display: 'flex', flexDirection: 'column', gap: 22 }}>
      {post.episodes.map((e) => (
        <div key={e.no} style={{ fontSize: 40, fontWeight: 700 }}>
          <span style={{ background: T.yellow, color: T.ink, fontWeight: 900, borderRadius: 10, padding: '2px 14px', marginRight: 16, fontSize: 32 }}>EP{e.no}</span>{e.question}
        </div>
      ))}
    </div>
    <div style={{ position: 'absolute', top: 940, width: '100%', display: 'flex', justifyContent: 'center', gap: 24 }}>
      {['栗栗', '棉棉', '咕咕爺爺'].map((n) => <Avatar key={n} name={n} size={150} />)}
    </div>
    <div style={{ position: 'absolute', bottom: 110, width: '100%', fontSize: 34, opacity: 0.85 }}>給爸媽參考：聽完故事，一起說說看 👉</div>
    <div style={{ position: 'absolute', bottom: 40, right: 64, fontSize: 28, opacity: 0.6 }}>1 / {total}</div>
  </AbsoluteFill>
);

/** 一集的單字：單字、中文、故事裡的例句 */
const VocabList: React.FC<{ e: VocabPost['episodes'][number]; page: number; total: number }> = ({ e, page, total }) => {
  const dense = e.words.length > 6;
  return (
    <AbsoluteFill style={{ fontFamily: T.font, color: T.cream }}>
      <Sky />
      <div style={{ position: 'absolute', top: 56, left: 64, fontSize: 34, fontWeight: 900, letterSpacing: 2 }}>🌙 Why Forest｜Episode {e.no}</div>
      <div style={{ position: 'absolute', top: 128, left: 64, right: 64, color: T.yellow, fontSize: 50, fontWeight: 900, lineHeight: 1.25 }}>{e.question}</div>
      <div style={{ position: 'absolute', top: 270, left: 64, right: 64, display: 'flex', flexDirection: 'column', gap: dense ? 18 : 28 }}>
        {e.words.map((w) => (
          <div key={w.word} style={{ borderLeft: `6px solid ${T.yellow}`, paddingLeft: 24 }}>
            <div style={{ fontSize: dense ? 44 : 50, fontWeight: 900 }}>
              {w.word}<span style={{ fontSize: dense ? 34 : 38, fontWeight: 700, color: T.yellow, marginLeft: 20 }}>{w.zh}</span>
            </div>
            <div style={{ fontSize: dense ? 27 : 30, opacity: 0.8, marginTop: 4, fontStyle: 'italic' }}>{w.example}</div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', bottom: 40, right: 64, fontSize: 28, opacity: 0.6 }}>{page} / {total}</div>
    </AbsoluteFill>
  );
};

export const PostCard: React.FC<PostProps> = ({ post, page }) => {
  const total = postPages(post);
  if (post.type === 'coloring') return <Coloring p={post.pages[page - 1]} page={page} total={total} />;
  return page === 1 ? <VocabCover post={post} total={total} /> : <VocabList e={post.episodes[page - 2]} page={page} total={total} />;
};
