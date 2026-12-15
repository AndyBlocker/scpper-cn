<template>
  <div class="a26" :class="{ 'a26-js': jsReady }">
    <header class="a26-top">
      <NuxtLink to="/" class="a26-brand">SCPPER-CN</NuxtLink>
      <span class="a26-top-meta">2026 年度总结 · 演示版</span>
      <button type="button" class="a26-index-btn" :aria-expanded="indexOpen" aria-controls="a26-index" @click="indexOpen = !indexOpen">
        <span class="lab">目录</span>
        <span class="cnt">{{ pad(active + 1) }}<i>/</i>{{ pad(slides.length || 1) }}</span>
      </button>
    </header>

    <Transition name="a26-index">
      <nav v-if="indexOpen" id="a26-index" class="a26-index" aria-label="目录" @click.self="indexOpen = false">
        <div class="a26-index-panel">
          <button
            v-for="(s, i) in slides"
            :key="s.id"
            type="button"
            class="a26-index-item"
            :class="{ cur: i === active, me: s.chapter === 'me' }"
            :style="{ '--i': i }"
            @click="indexOpen = false; go(i)"
          >
            <span class="n">{{ pad(i + 1) }}</span>
            <span class="t">{{ s.label }}</span>
          </button>
        </div>
      </nav>
    </Transition>

    <main ref="deckRef" class="a26-deck">
      <section v-if="!site" id="unavailable" data-slide data-label="暂不可用" class="a26-slide on">
        <div class="a26-spread stack"><h1 class="a26-h2">数据暂时加载不了，请稍后刷新。</h1></div>
      </section>

      <template v-else>
        <!-- 封面 -->
        <section id="cover" data-slide data-label="封面" data-chapter="site" class="a26-slide a26-cover" :class="on('cover')">
          <div class="a26-spread split cover">
            <div class="a26-anchor">
              <p class="a26-kicker">SCP-CN · 截至 {{ asOfLabel }}</p>
              <h1 class="a26-cover-year" aria-label="2026">
                <span v-for="(ch, i) in '2026'" :key="i" class="digit" :style="{ '--i': i }" aria-hidden="true">{{ ch }}</span>
              </h1>
              <p class="a26-cover-sub">这一年中文站的投票、翻译、讨论和新用户</p>
              <ClientOnly>
                <Annual2026UserPicker :busy="userLoading" :message="userError" :my-wid="myWid" @pick="pickUser" />
              </ClientOnly>
              <div class="a26-cover-foot">
                <button type="button" class="a26-btn" @click="goId(me ? 'me' : 'overview')">{{ me ? '看个人数据' : '看全站数据' }} <span aria-hidden="true">↓</span></button>
                <button v-if="me" type="button" class="a26-btn ghost" @click="goId('overview')">跳到全站</button>
                <span class="a26-hint">滚动、轻扫或按 ↓ 翻页</span>
              </div>
            </div>
            <div class="a26-flow">
              <div class="a26-card fact" style="--d: .7; --i: 0">
                <b>{{ fmtInt(site.totals.liveTranslations[1]) }}</b>
                <span>篇翻译在站，去年这时是 {{ fmtInt(site.totals.liveTranslations[0]) }} 篇</span>
              </div>
              <div class="a26-card fact" style="--d: 1.05; --i: 1">
                <b>{{ fmtInt(site.totals.newUsers[1]) }}</b>
                <span>个新用户</span>
              </div>
              <div class="a26-card fact" style="--d: 1.4; --i: 2">
                <b>{{ fmtPct(site.archive.oldShare, 0) }}</b>
                <span>的票投给了往年的页面</span>
              </div>
            </div>
          </div>
          <figure class="a26-skyline" aria-label="2026 年每天的票数">
            <svg :viewBox="`0 0 ${skyline.n} 100`" preserveAspectRatio="none" aria-hidden="true">
              <rect v-for="b in skyline.bars" :key="b.x" :x="b.x + 0.12" :y="100 - b.h" width="0.76" :height="b.h" :class="{ peak: b.peak }" />
            </svg>
            <figcaption>每天的票数，1 月 1 日 – {{ asOfLabel }}</figcaption>
          </figure>
        </section>

        <!-- 个人 -->
        <template v-if="me">
          <section id="me" data-slide data-label="个人概览" data-chapter="me" class="a26-slide" :class="on('me')">
            <div class="a26-spread split">
              <div class="a26-anchor">
                <p class="a26-chapter">个人</p>
                <h2 class="a26-h2">{{ me.name }}</h2>
                <p class="a26-cap">
                  <template v-if="me.since === 2026">今年新来，</template><template v-else-if="me.since">{{ me.since }} 年起有记录，</template>2026 年活跃 {{ fmtInt(me.activeDays || 0) }} 天
                </p>
              </div>
              <div class="a26-flow">
                <dl class="a26-card a26-sheet" style="--d: 1; --i: 0">
                  <div v-if="me.votes">
                    <dt>投票</dt>
                    <dd><b>{{ fmtInt(me.votes.n) }}</b> 票（+{{ fmtInt(me.votes.up) }} / −{{ fmtInt(me.votes.down) }}），{{ me.votes.days }} 天</dd>
                  </div>
                  <div v-if="me.forum">
                    <dt>讨论区</dt>
                    <dd><b>{{ fmtInt(me.forum.posts) }}</b> 帖，新开 {{ me.forum.threads }} 个<template v-if="me.forum.replies">，被回复 {{ me.forum.replies }} 次</template><template v-if="me.forum.firstResp >= 3">，{{ me.forum.firstResp }} 次抢到第一个回帖</template>；常在 {{ me.forum.peakHour }} 点</dd>
                  </div>
                  <div v-if="me.edits">
                    <dt>编辑</dt>
                    <dd><b>{{ fmtInt(me.edits.n) }}</b> 次，{{ me.edits.pages }} 个页面<template v-if="me.edits.maint">，改过别人作品 {{ me.edits.maint }} 篇</template></dd>
                  </div>
                  <div v-if="me.author">
                    <dt>作品</dt>
                    <dd><b>{{ me.author.works }}</b> 篇（原创 {{ me.author.originals }}，翻译 {{ me.author.translations }}），在站 {{ me.author.live }} 篇</dd>
                  </div>
                  <div v-if="me.newcomer">
                    <dt>入站</dt>
                    <dd>{{ isoLabel(me.newcomer.first) }}第一次{{ FIRST_TYPE_SHORT[me.newcomer.type || ''] || '活动' }}<template v-if="me.newcomer.daysToPost != null">，{{ dayAfter(me.newcomer.daysToPost) }}发第一帖</template><template v-if="me.newcomer.daysToWork != null">，{{ dayAfter(me.newcomer.daysToWork) }}发第一篇作品</template></dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section v-if="meCal" id="me-calendar" data-slide data-label="个人日历" data-chapter="me" class="a26-slide" :class="on('me-calendar')">
            <div class="a26-spread stack">
              <div class="a26-anchor">
                <h2 class="a26-h2">活跃日历</h2>
                <p class="a26-cap">投票、发帖、编辑都算。最长连着 {{ me.streak }} 天<template v-if="me.peak">；{{ dayLabel(site.calendar.start, me.peak.day) }}最多，{{ me.peak.n }} 次</template></p>
              </div>
              <div class="a26-flow">
                <div class="a26-card" style="--d: 1; --i: 0">
                  <Annual2026Calendar :start="site.calendar.start" :values="meCal" unit="次" :active="isOn('me-calendar')" />
                </div>
              </div>
            </div>
          </section>

          <section v-if="me.votes" id="me-votes" data-slide data-label="个人投票" data-chapter="me" class="a26-slide" :class="on('me-votes')">
            <div class="a26-spread split">
              <div class="a26-anchor">
                <h2 class="a26-h2">投票</h2>
                <template v-if="eraLead">
                  <p class="a26-hero-num">{{ fmtPct(eraLead.share, 0) }}</p>
                  <p class="a26-cap">投给了{{ eraLead.label }}。全站中位数是 {{ fmtPct(eraLead.site, 0) }}</p>
                </template>
                <p v-else class="a26-cap">今年 {{ fmtInt(me.votes.n) }} 票，太少了，不看年代分布</p>
                <p v-if="me.votes.oldest" class="a26-note">投过的最老的作品：<NuxtLink :to="`/page/${me.votes.oldest.wid}`">{{ me.votes.oldest.title }}</NuxtLink>（{{ me.votes.oldest.year }}）</p>
              </div>
              <div class="a26-flow">
                <div v-if="eraLead" class="a26-card" style="--d: .8; --i: 0">
                  <p class="a26-card-h">按页面的发布年份</p>
                  <div class="a26-seg" role="img" :aria-label="eraAria">
                    <span v-for="(e, i) in me.votes.eras" :key="e[0]" class="a26-seg-part" :class="[`s${i}`, { empty: !e[1] }]" :style="{ flexGrow: e[1], '--i': i }">
                      <b v-if="eraShare(e[1]) >= 0.1">{{ fmtPct(eraShare(e[1]), 0) }}</b>
                    </span>
                  </div>
                  <div class="a26-legend">
                    <span v-for="(e, i) in me.votes.eras" :key="e[0]"><i :class="`s${i}`" />{{ e[0] }} · {{ e[1] }}</span>
                  </div>
                </div>
                <div v-if="me.votes.cats" class="a26-card" style="--d: 1.25; --i: 1">
                  <p class="a26-card-h">+1 按体裁（{{ fmtInt(me.votes.catsTotal || 0) }} 票，只算有体裁标签的作品）</p>
                  <div class="a26-hbars">
                    <div v-for="(c, i) in me.votes.cats" :key="c[0]" class="row" :style="{ '--i': i }">
                      <span class="lab">{{ c[0] }}</span>
                      <span class="track"><i class="a26-grow accent" :style="{ width: `${(c[1] / catMax) * 100}%` }" /></span>
                      <span class="val">{{ c[1] }}</span>
                    </div>
                  </div>
                  <p v-if="me.votes.orig != null" class="a26-note">所有作品票（含 −1）：原创 {{ fmtInt(me.votes.orig) }}，翻译 {{ fmtInt(me.votes.transl || 0) }}</p>
                </div>
              </div>
            </div>
          </section>

          <section v-if="me.author" id="me-works" data-slide data-label="个人作品" data-chapter="me" class="a26-slide" :class="on('me-works')">
            <div class="a26-spread split">
              <div class="a26-anchor">
                <h2 class="a26-h2">{{ worksHead }}</h2>
                <p class="a26-cap">
                  署名 {{ me.author.works }} 篇，在站 {{ me.author.live }} 篇<template v-if="worksLead !== 'supporters'">；{{ fmtInt(me.author.supporters) }} 人投过 +1</template><template v-if="me.author.supNewShare != null && me.author.supporters >= 10">；投 +1 的人里 {{ fmtPct(me.author.supNewShare, 0) }} 是今年新来的</template><template v-if="me.author.citedBy && worksLead !== 'cited'">；{{ me.author.citedBy }} 篇别人的新作链了{{ subjSp }}的原创</template>
                </p>
              </div>
              <div class="a26-flow">
                <div v-if="me.author.top.length" class="a26-card" style="--d: 1.1; --i: 0">
                  <p class="a26-card-h">在站作品，按评分</p>
                  <ol class="a26-list">
                    <li v-for="w in me.author.top" :key="w.wid">
                      <NuxtLink :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink>
                      <span class="meta">{{ w.kind === 'original' ? '原创' : '翻译' }}</span>
                      <span class="num">{{ w.rating > 0 ? '+' : '' }}{{ w.rating }}</span>
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          </section>
        </template>

        <!-- 全站 -->
        <section id="overview" data-slide data-label="全站数字" data-chapter="site" class="a26-slide" :class="on('overview')">
          <div class="a26-spread split">
            <div class="a26-anchor">
              <p class="a26-chapter">全站</p>
              <h2 class="a26-h2">全站数字</h2>
              <p class="a26-cap">1 月 1 日到 12 月 14 日，和去年同期比</p>
              <p class="a26-note">
                投票按页面、用户、日期去重；编辑按修订号去重；作品只算现在还在站的。另有 {{ fmtInt(site.maintenance.maintainers) }} 人改过别人的作品（{{ fmtInt(site.maintenance.works) }} 篇）。
                2025 年 9 月前，发出来很快就删掉的页面没抓到，所以不比发文数和删除数。
              </p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1; --i: 0">
                <table class="a26-table">
                  <thead><tr><th /><th class="num">2025</th><th class="num">2026</th><th class="num">变化</th></tr></thead>
                  <tbody>
                    <tr v-for="(t, i) in totals" :key="t.k" :style="{ '--i': i }">
                      <td>{{ t.k }}</td>
                      <td class="num">{{ fmtInt(t.v[0]) }}</td>
                      <td class="num strong">{{ fmtInt(t.v[1]) }}</td>
                      <td class="num"><span class="chg" :class="{ up: t.v[1] > t.v[0] }">{{ fmtGrowth(t.v[0], t.v[1]) }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <section id="rhythm" data-slide data-label="每天的票" data-chapter="site" class="a26-slide" :class="on('rhythm')">
          <div class="a26-spread stack">
            <div class="a26-anchor">
              <h2 class="a26-h2">每天的票数</h2>
              <p class="a26-cap">最多是 {{ dayLabel(site.calendar.start, peakIdx) }}，{{ fmtInt(site.calendar.votes[peakIdx]) }} 票。带红框的日子点开有说明</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1; --i: 0">
                <Annual2026Calendar :start="site.calendar.start" :values="site.calendar.votes" :notes="site.calendar.notes" unit="票" :active="isOn('rhythm')" />
              </div>
            </div>
          </div>
        </section>

        <section id="translation" data-slide data-label="翻译" data-chapter="site" class="a26-slide" :class="on('translation')">
          <span class="a26-ghost" aria-hidden="true">{{ fmtGrowth(site.totals.liveTranslations[0], site.totals.liveTranslations[1]) }}</span>
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">翻译翻了一倍多</h2>
              <p class="a26-cap">
                在站翻译 {{ fmtInt(site.totals.liveTranslations[0]) }} → {{ fmtInt(site.totals.liveTranslations[1]) }} 篇。
                日文 {{ jp.y2025 }} → {{ jp.y2026 }}；SCP-9000 段 {{ site.translation.series10[0] }} → {{ site.translation.series10[1] }}；
                重译 {{ site.translation.retranslation[0] }} → {{ site.translation.retranslation[1] }}；译者 {{ site.translation.translators[0] }} → {{ site.translation.translators[1] }} 人
              </p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <div class="a26-card-h row"><span>各语种发布数</span><span class="a26-legend"><span><i class="dim" />2025</span><span><i class="accent" />2026</span></span></div>
                <div class="a26-pairs">
                  <div v-for="(b, i) in site.translation.branches" :key="b.key" class="row" :style="{ '--i': i }">
                    <span class="lab">{{ b.label }}</span>
                    <span class="bars">
                      <span class="track"><i class="a26-grow dim" :style="{ width: `${(b.y2025 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2025) }}</em></span>
                      <span class="track"><i class="a26-grow accent" :style="{ width: `${(b.y2026 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2026) }}</em></span>
                    </span>
                  </div>
                </div>
              </div>
              <div class="a26-card a26-vs" style="--d: 1.35; --i: 1">
                <p class="a26-card-h">发布 30 天内的票数（中位数）</p>
                <div class="pair">
                  <span><b>{{ fmtInt(site.exposure.original.median) }}</b>原创</span>
                  <span><b class="accent">{{ fmtInt(site.exposure.translation.median) }}</b>翻译</span>
                </div>
                <p class="a26-note">
                  1–10 月发布、现在还在站的：原创 {{ fmtInt(site.exposure.original.n) }} 篇，翻译 {{ fmtInt(site.exposure.translation.n) }} 篇<template v-if="site.exposure.original.ci[0] !== site.exposure.original.ci[1]">（原创中位数的 95% 置信区间 {{ site.exposure.original.ci[0] }}–{{ site.exposure.original.ci[1] }}）</template>。不少人读过原文，票少不等于没人看。
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="cohorts" data-slide data-label="投票的人" data-chapter="site" class="a26-slide" :class="on('cohorts')">
          <span class="a26-ghost" aria-hidden="true">{{ fmtPct(site.cohortRecentShare, 0) }}</span>
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">一半以上的票，来自这两年才来的人</h2>
              <p class="a26-cap">
                按投票人第一次活动的年份分组：2025、2026 年来的人投了 {{ fmtPct(site.cohortRecentShare) }}，共 {{ fmtInt(site.totals.votes[1]) }} 票。第一次活动不等于注册时间
              </p>
            </div>
            <div class="a26-flow">
              <figure class="a26-card a26-strata" role="img" :aria-label="strataAria" style="--d: 1.1; --i: 0">
                <div v-for="(c, i) in strata" :key="c.label" class="layer" :class="`s${i}`" :style="{ flexGrow: c.share, '--i': i }">
                  <span class="lab">{{ cohortLabel(c.label) }}</span><span class="val">{{ fmtPct(c.share) }}</span>
                </div>
              </figure>
            </div>
          </div>
        </section>

        <section id="archive" data-slide data-label="老页面" data-chapter="site" class="a26-slide" :class="on('archive')">
          <span class="a26-ghost" aria-hidden="true">{{ fmtPct(site.archive.oldShare, 0) }}</span>
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">四成的票投给了老页面</h2>
              <p class="a26-cap">{{ fmtPct(site.archive.oldShare) }} 投给 2026 年以前的页面，{{ fmtPct(site.archive.fiveYearShare, 0) }} 投给五年以上的。2025 年是 {{ fmtPct(site.archive.oldShare2025) }}</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .75; --i: 0">
                <p class="a26-card-h">2026 年的票，按页面发布年份</p>
                <div class="a26-cols" role="img" :aria-label="archAria">
                  <span v-for="(y, i) in archYears" :key="y.year" class="col" :title="`${y.year}：${fmtInt(y.votes)} 票`" :style="{ '--i': i }">
                    <i class="a26-rise" :class="{ accent: y.votes === archMax }" :style="{ height: `${(y.votes / archMax) * 100}%` }" /><em>{{ String(y.year).slice(2) }}</em>
                  </span>
                </div>
              </div>
              <div class="a26-card" style="--d: 1.3; --i: 1">
                <p class="a26-card-h">2020 年前的页面，今年票最多</p>
                <ol class="a26-list">
                  <li v-for="e in site.archive.evergreen" :key="e.title">
                    <NuxtLink v-if="e.wid" :to="`/page/${e.wid}`">{{ e.title }}</NuxtLink><span v-else>{{ e.title }}</span>
                    <span class="meta">{{ e.year }}</span><span class="num">{{ fmtInt(e.votes) }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section id="newcomers" data-slide data-label="新用户" data-chapter="site" class="a26-slide" :class="on('newcomers')">
          <span class="a26-ghost" aria-hidden="true">{{ fmtInt(site.newcomers.n) }}</span>
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">{{ fmtInt(site.newcomers.n) }} 个新用户</h2>
              <p class="a26-cap">2026 年第一次在站内活动的账号</p>
            </div>
            <div class="a26-flow">
              <dl class="a26-card a26-sheet" style="--d: 1; --i: 0">
                <div><dt>第一步</dt><dd>投票 <b>{{ fmtInt(site.newcomers.firstType.vote || 0) }}</b>（{{ share(site.newcomers.firstType.vote) }}），发帖 <b>{{ fmtInt(site.newcomers.firstType.forum_post || 0) }}</b>（{{ share(site.newcomers.firstType.forum_post) }}）</dd></div>
                <div><dt>发过帖</dt><dd><b>{{ fmtInt(site.newcomers.posted) }}</b>（{{ share(site.newcomers.posted) }}）</dd></div>
                <div><dt>发过作品</dt><dd><b>{{ fmtInt(site.newcomers.wrote) }}</b>（{{ share(site.newcomers.wrote) }}），从来站到发作品的中位数是 {{ site.newcomers.daysToWork }} 天</dd></div>
                <div><dt>三个月内回来</dt><dd><b>{{ fmtPct(site.newcomers.returned) }}</b>（1–5 月来的人；去年同期 {{ fmtPct(site.newcomers.returned2025) }}）</dd></div>
                <div><dt>第一次署名</dt><dd>{{ fmtInt(site.firstWorks.debutAuthors) }} 位作者，作品 30 天内被删 <b>{{ fmtPct(site.firstWorks.debutRate) }}</b>（其他作者 {{ fmtPct(site.firstWorks.otherRate) }}）；被删的有 {{ site.firstWorks.reposted }} 篇改完又用原标题重发</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <section id="forum" data-slide data-label="讨论区" data-chapter="site" class="a26-slide" :class="on('forum')">
          <span class="a26-ghost" aria-hidden="true">{{ fmtPct(site.forum.critique.rate, 0) }}</span>
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">草稿与批判区，{{ fmtPct(site.forum.critique.rate, 0) }} 的新帖一周内有人回</h2>
              <p class="a26-cap">第一条回复要等的中位数是 {{ site.forum.critique.waitH.toFixed(1) }} 小时；到 12 月 14 日还有 {{ fmtInt(site.forum.critique.unanswered) }} 帖没人回</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <p class="a26-card-h">各版块新帖一周内有回复的比例（不含新人报到区）</p>
                <div class="a26-hbars wide">
                  <div v-for="(r, i) in forumRows" :key="r.section" class="row" :class="{ hl: r.section === '帮助：草稿与批判' }" :style="{ '--i': i }">
                    <span class="lab">{{ r.section.replace('帮助：', '') }}</span>
                    <span class="track"><i class="a26-grow" :style="{ width: `${r.rate * 100}%` }" /></span>
                    <span class="val">{{ fmtPct(r.rate, 0) }}</span>
                  </div>
                </div>
              </div>
              <div class="a26-card a26-clockcard" style="--d: 1.35; --i: 1">
                <Annual2026Clock :hours="site.forum.hours" :active="isOn('forum')" center-label="发帖最多" />
                <div>
                  <p class="a26-card-h">全站每个小时的发帖数</p>
                  <p class="a26-cap">{{ forumPeak }} 点最多，{{ fmtInt(site.forum.hours[forumPeak]) }} 帖；{{ forumLow }} 点最少，{{ fmtInt(site.forum.hours[forumLow]) }} 帖</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="contests" data-slide data-label="竞赛" data-chapter="site" class="a26-slide" :class="on('contests')">
          <div class="a26-spread stack">
            <div class="a26-anchor">
              <h2 class="a26-h2">竞赛</h2>
              <p class="a26-cap">10 篇以上参赛作品的竞赛；横条是中间 80% 投稿的日期</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1; --i: 0">
                <Annual2026Timeline :items="site.contests" :active="isOn('contests')" />
              </div>
              <p class="a26-note" style="--d: 1.2; --i: 1">
                竞赛稿 30 天内被删得少（老作者 {{ fmtPct(site.contestStrata.veteran[0]) }}，非竞赛 {{ fmtPct(site.contestStrata.veteran[1]) }}），在站评分的中位数差不多。两边的作者和投稿流程本来就不一样，不能说是竞赛的作用。
              </p>
            </div>
          </div>
        </section>

        <section id="words" data-slide data-label="新词" data-chapter="site" class="a26-slide" :class="on('words')">
          <div class="a26-spread stack">
            <div class="a26-anchor">
              <h2 class="a26-h2">今年多起来的词</h2>
              <p class="a26-cap">至少 12 篇原创、5 位作者用过，比 2021–2025 年常见得多。倍数 = 今年用到它的原创比例 ÷ 往年</p>
            </div>
            <ul class="a26-flow a26-words">
              <li v-for="(w, i) in site.words" :key="w.word" class="a26-card" :style="{ '--d': 0.7 + (i % 3) * 0.35, '--i': i, '--s': wordSize(w.authors) }">
                <span class="w">{{ w.word }}</span>
                <span class="m">{{ w.label }}</span>
                <span class="k"><b>{{ w.ratio }}×</b> · {{ w.authors }} 位作者</span>
              </li>
            </ul>
            <p class="a26-note">内容警告组件里的固定用词不算（今年约 {{ cwAuthors }} 位作者用了这类组件）</p>
          </div>
        </section>

        <section id="links" data-slide data-label="被链接" data-chapter="site" class="a26-slide" :class="on('links')">
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">新作最常链接的页面</h2>
              <p class="a26-cap">{{ fmtInt(site.citations.works) }} 篇在站新作里，{{ fmtInt(site.citations.citing) }} 篇链了别人的作品。数字是链过来的新作篇数，不算自己链自己和导航页</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <p class="a26-card-h">所有页面</p>
                <ol class="a26-list big">
                  <li v-for="w in site.citations.classics" :key="w.title">
                    <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink><span v-else>{{ w.title }}</span>
                    <span class="meta">{{ w.year }}</span><span class="num">{{ w.n }}</span>
                  </li>
                </ol>
              </div>
              <div v-if="site.citations.new.length" class="a26-card" style="--d: 1.3; --i: 1">
                <p class="a26-card-h">2026 年新作</p>
                <ol class="a26-list">
                  <li v-for="w in site.citations.new" :key="w.title">
                    <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink><span v-else>{{ w.title }}</span>
                    <span class="meta" /><span class="num">{{ w.n }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section id="end" data-slide data-label="说明" data-chapter="site" class="a26-slide" :class="on('end')">
          <div class="a26-spread split">
            <div class="a26-anchor">
              <h2 class="a26-h2">说明</h2>
              <div class="a26-end-actions">
                <button type="button" class="a26-btn" @click="go(0)">回到开头</button>
                <button v-if="me" type="button" class="a26-btn ghost" @click="copyLink">{{ copied ? '链接已复制' : '复制个人页链接' }}</button>
                <NuxtLink to="/annual2025" class="a26-btn ghost">2025 年度总结</NuxtLink>
              </div>
            </div>
            <div class="a26-flow">
              <ul class="a26-card a26-method" style="--d: 1; --i: 0">
                <li>演示版，数据到 {{ asOfLabel }}；正式版 12 月 25 日截止后重算</li>
                <li>投票只记到日期，没有具体时刻，所以没有按小时的投票统计</li>
                <li>2025 年 9 月前，发出来很快就删的页面没抓到，两年的发文数、删除数不能直接比</li>
                <li>分组之间的差别只是统计上的，不代表谁导致了谁</li>
                <li>“第一次活动”不是注册时间</li>
              </ul>
            </div>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { A26Site, A26User } from '~/composables/useAnnual2026'
import { dayLabel, fmtGrowth, fmtInt, fmtPct } from '~/composables/useAnnual2026'
import { useAuth } from '~/composables/useAuth'

definePageMeta({ layout: 'blank' })
useHead({
  title: '2026 年度总结（演示版）',
  meta: [{ name: 'description', content: 'SCP-CN 2026 年度数据演示版：翻译、投票、老页面、新用户、讨论区、竞赛，以及个人数据。' }]
})

const FIRST_TYPE_SHORT: Record<string, string> = { vote: '投票', forum_post: '发帖', revision: '编辑', attribution: '署名' }

const { $bff } = useNuxtApp()
const { user: authUser } = useAuth()

const { data: siteData } = await useAsyncData('annual2026-site', () => ($bff as any)('/annual-summary/2026/site.json') as Promise<A26Site>)
const site = computed(() => siteData.value || null)
const asOfLabel = computed(() => (site.value ? isoLabel(site.value.asOf) : ''))

function isoLabel(iso: string) {
  const [, m, d] = iso.split('-').map(Number)
  return `${m} 月 ${d} 日`
}
function dayAfter(n: number) {
  return n === 0 ? '当天' : `第 ${n} 天`
}
const share = (n?: number) => fmtPct((n || 0) / (site.value?.newcomers.n || 1), 0)

// 封面的"天际线"：每天一根细柱
const skyline = computed(() => {
  const v = site.value?.calendar.votes || []
  const max = Math.max(1, ...v)
  const peak = v.indexOf(max)
  return { n: v.length || 1, bars: v.map((x, i) => ({ x: i, h: Math.max(1.5, (x / max) * 100), peak: i === peak })) }
})

// ---------- 个人数据 ----------
const me = ref<A26User | null>(null)
const userLoading = ref(false)
const userError = ref<string | null>(null)
const myWid = computed(() => {
  const w = (authUser.value as any)?.linkedWikidotId
  return typeof w === 'number' ? w : null
})
const isSelf = computed(() => !!me.value && me.value.wid === myWid.value)
// 用户名多为拉丁字母，夹在中文里时前后留空格
const subjSp = computed(() => (isSelf.value ? '你' : ` ${me.value?.name || ''} `))

async function loadUser(wid: number, jump: boolean) {
  userLoading.value = true
  userError.value = null
  try {
    const data = await ($bff as any)(`/annual-summary/2026/users/${wid}.json`) as A26User
    me.value = data
    const url = new URL(window.location.href)
    url.searchParams.set('u', String(wid))
    url.hash = ''
    window.history.replaceState(window.history.state, '', url.toString())
    await nextTick()
    collect()
    if (jump) goId('me')
  } catch (e: any) {
    const status = e?.response?.status ?? e?.statusCode
    userError.value = status === 404 ? '没找到这个用户 2026 年的活动。' : '加载失败，请稍后再试。'
  } finally {
    userLoading.value = false
  }
}
function pickUser(h: { wikidotId: number }) { loadUser(h.wikidotId, true) }

const meCal = computed(() => {
  if (!me.value?.cal || !site.value) return null
  const arr = new Array(site.value.calendar.votes.length).fill(0)
  for (const [d, n] of me.value.cal) if (d >= 0 && d < arr.length) arr[d] = n
  return arr
})
const eraTotal = computed(() => (me.value?.votes?.eras || []).reduce((a, e) => a + e[1], 0) || 1)
const eraShare = (n: number) => n / eraTotal.value
const eraAria = computed(() => (me.value?.votes?.eras || []).map(e => `${e[0]} ${e[1]} 票`).join('，'))
// 大数字展示占多数的一侧，全站中位数也换算到同一侧
const eraLead = computed(() => {
  const s = me.value?.votes?.oldShare
  if (s == null || !me.value?.votes?.eras) return null
  const m = me.value.votes.siteOldMedian ?? 0
  return s >= 0.5 ? { share: s, site: m, label: '2026 年以前的页面' } : { share: 1 - s, site: 1 - m, label: '今年的新页面' }
})
const catMax = computed(() => Math.max(1, ...(me.value?.votes?.cats || []).map(c => c[1])))
const worksLead = computed(() => {
  const a = me.value?.author
  if (!a) return null
  if (a.citedBy >= 3) return 'cited'
  if (a.supporters >= 10) return 'supporters'
  return null
})
const worksHead = computed(() => {
  const a = me.value?.author
  if (!a) return ''
  if (worksLead.value === 'cited') return `${a.citedBy} 篇别人的新作链了${subjSp.value}的原创`
  if (worksLead.value === 'supporters') return `${fmtInt(a.supporters)} 人给${subjSp.value}的作品投了 +1`
  return '作品'
})

// ---------- 全站派生 ----------
const totals = computed(() => {
  const t = site.value!.totals
  return [
    { k: '投票', v: t.votes }, { k: '投票人数', v: t.voters }, { k: '编辑次数', v: t.revisions }, { k: '编辑人数', v: t.editors },
    { k: '回帖', v: t.posts }, { k: '回帖人数', v: t.posters }, { k: '在站原创', v: t.liveOriginals }, { k: '在站翻译', v: t.liveTranslations }
  ]
})
const peakIdx = computed(() => {
  const v = site.value!.calendar.votes
  return v.indexOf(Math.max(...v))
})
const jp = computed(() => site.value!.translation.branches.find(b => b.key === 'jp') || { y2025: 0, y2026: 0 })
const transMax = computed(() => Math.max(1, ...site.value!.translation.branches.map(b => Math.max(b.y2025, b.y2026))))
const strata = computed(() => [...site.value!.cohorts].reverse())
const cohortLabel = (l: string) => (/年/.test(l) ? l.replace('及以前', '及更早') : `${l} 年来的`)
const strataAria = computed(() => strata.value.map(c => `${cohortLabel(c.label)} ${fmtPct(c.share)}`).join('，'))
const archYears = computed(() => site.value!.archive.byYear.filter(y => y.year < 2026))
const archMax = computed(() => Math.max(1, ...archYears.value.map(y => y.votes)))
const archAria = computed(() => archYears.value.map(y => `${y.year} 年 ${y.votes} 票`).join('，'))
const forumPeak = computed(() => { const h = site.value!.forum.hours; return h.indexOf(Math.max(...h)) })
const forumLow = computed(() => { const h = site.value!.forum.hours; return h.indexOf(Math.min(...h)) })
const forumRows = computed(() => [...site.value!.forum.response].sort((a, b) => b.rate - a.rate).slice(0, 8))
const wordMax = computed(() => Math.max(1, ...site.value!.words.map(w => w.authors)))
const wordSize = (a: number) => (0.6 + 0.4 * (a / wordMax.value)).toFixed(3)
const cwAuthors = computed(() => Math.max(0, ...site.value!.cwWords.map(w => w.authors)))

// ---------- 翻页 ----------
const deckRef = ref<HTMLElement | null>(null)
const slides = ref<{ id: string; label: string; chapter: string }[]>([])
const active = ref(0)
const seen = ref<Record<string, boolean>>({})
const jsReady = ref(false)
const copied = ref(false)
const indexOpen = ref(false)
let io: IntersectionObserver | null = null

const pad = (n: number) => String(n).padStart(2, '0')
const on = (id: string) => ({ on: !!seen.value[id] })
const isOn = (id: string) => !!seen.value[id]

function collect() {
  const deck = deckRef.value
  if (!deck) return
  const els = Array.from(deck.querySelectorAll<HTMLElement>('[data-slide]'))
  slides.value = els.map(el => ({ id: el.id, label: el.dataset.label || '', chapter: el.dataset.chapter || 'site' }))
  io?.disconnect()
  // 用视口中线附近的窄带判定"当前页"：比视口还高的页面（手机上常见）也能被激活
  io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue
      const id = (e.target as HTMLElement).id
      seen.value = { ...seen.value, [id]: true }
      const i = slides.value.findIndex(s => s.id === id)
      if (i >= 0 && i !== active.value) active.value = i
    }
  }, { root: deck, rootMargin: '-40% 0px -40% 0px', threshold: 0 })
  els.forEach(el => io!.observe(el))
}

function goId(id: string) {
  const i = slides.value.findIndex(s => s.id === id)
  if (i >= 0) go(i)
}

function go(i: number) {
  const deck = deckRef.value
  const s = slides.value[Math.max(0, Math.min(slides.value.length - 1, i))]
  if (!deck || !s) return
  const el = document.getElementById(s.id)
  if (!el) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  deck.scrollTo({ top: el.offsetTop, behavior: smooth ? 'smooth' : 'auto' })
}

function onKey(ev: KeyboardEvent) {
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return
  if (ev.key === 'Escape' && indexOpen.value) { indexOpen.value = false; return }
  const t = ev.target as HTMLElement | null
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
  const k = ev.key
  if (k === 'ArrowDown' || k === 'PageDown' || k === 'j' || (k === ' ' && !ev.shiftKey)) { ev.preventDefault(); go(active.value + 1) }
  else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k' || (k === ' ' && ev.shiftKey)) { ev.preventDefault(); go(active.value - 1) }
  else if (k === 'Home') { ev.preventDefault(); go(0) }
  else if (k === 'End') { ev.preventDefault(); go(slides.value.length - 1) }
}

watch(active, (i) => {
  const s = slides.value[i]
  if (!s || !jsReady.value) return
  const url = new URL(window.location.href)
  url.hash = i === 0 ? '' : s.id
  window.history.replaceState(window.history.state, '', url.toString())
})

async function copyLink() {
  if (!me.value) return
  const url = `${window.location.origin}/annual2026?u=${me.value.wid}`
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    window.prompt?.('复制这个链接', url)
  }
}

onMounted(async () => {
  seen.value = { cover: true }
  jsReady.value = true
  await nextTick()
  collect()
  window.addEventListener('keydown', onKey)
  const u = new URL(window.location.href).searchParams.get('u')
  const hash = window.location.hash.slice(1)
  if (u && /^\d+$/.test(u)) await loadUser(Number(u), !hash)
  if (hash) {
    const i = slides.value.findIndex(s => s.id === hash)
    if (i > 0) requestAnimationFrame(() => { const el = document.getElementById(hash); if (el && deckRef.value) deckRef.value.scrollTop = el.offsetTop })
  }
})
onBeforeUnmount(() => { io?.disconnect(); window.removeEventListener('keydown', onKey) })
</script>

<style>
/*
 * 版式：跨页杂志。每页左侧是相对固定的"主干"（标题、要点），右侧是内容卡片；
 * 翻页时主干几乎不动，卡片按各自深度 --d 以不同速度流过（CSS 滚动驱动动画，view-timeline）。
 * 颜色跟随站点配色方案的 --accent；图表用墨色条形 + 主色单色阶。
 */
.a26 {
  --a26-accent: var(--g-accent, rgb(10 132 255));
  --a26-canvas: #eef0f3; --a26-card: #ffffff; --a26-ink: #111418; --a26-ink2: #4b525b; --a26-mute: #79808a;
  --a26-rule: rgba(15, 23, 42, .09); --a26-bar: #2c3138; --a26-dim: #b4b9c0;
  --a26-shadow: 0 1px 0 rgba(15, 23, 42, .04), 0 18px 40px -22px rgba(15, 23, 42, .28);
  --a26-shadow-hi: 0 1px 0 rgba(15, 23, 42, .05), 0 26px 50px -24px rgba(15, 23, 42, .36);
  --a26-h0: #e8ebef;
  --a26-h1: color-mix(in oklab, var(--a26-accent) 22%, #fff); --a26-h2: color-mix(in oklab, var(--a26-accent) 48%, #fff);
  --a26-h3: var(--a26-accent); --a26-h4: color-mix(in oklab, var(--a26-accent) 72%, #0b1220); --a26-h5: color-mix(in oklab, var(--a26-accent) 46%, #0b1220);
  --a26-sans: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", system-ui, sans-serif;
  --a26-mono: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --a26-top: 56px;
  --a26-travel: 150px;
  --a26-ease: cubic-bezier(.2, .8, .2, 1);
  position: fixed; inset: 0; color: var(--a26-ink); font-family: var(--a26-sans); -webkit-font-smoothing: antialiased; color-scheme: light;
  background-color: var(--a26-canvas);
  background-image: radial-gradient(color-mix(in oklab, var(--a26-ink) 9%, transparent) 1px, transparent 1.2px);
  background-size: 22px 22px;
}
html.dark .a26 {
  --a26-canvas: #0f1114; --a26-card: #181b1f; --a26-ink: #eceae6; --a26-ink2: #b4b9c1; --a26-mute: #848b94;
  --a26-rule: rgba(255, 255, 255, .08); --a26-bar: #c3c7cd; --a26-dim: #4b5058;
  --a26-shadow: 0 1px 0 rgba(255, 255, 255, .03) inset, 0 22px 44px -24px rgba(0, 0, 0, .7);
  --a26-shadow-hi: 0 1px 0 rgba(255, 255, 255, .05) inset, 0 28px 54px -24px rgba(0, 0, 0, .8);
  --a26-h0: #23272c;
  --a26-h1: color-mix(in oklab, var(--a26-accent) 28%, #15171a); --a26-h2: color-mix(in oklab, var(--a26-accent) 55%, #15171a);
  --a26-h3: var(--a26-accent); --a26-h4: color-mix(in oklab, var(--a26-accent) 70%, #fff); --a26-h5: color-mix(in oklab, var(--a26-accent) 42%, #fff);
  color-scheme: dark;
}
@media (max-width: 860px) { .a26 { --a26-travel: 56px; } }
.a26 a { color: inherit; text-decoration: underline; text-decoration-color: color-mix(in oklab, var(--a26-accent) 45%, transparent); text-underline-offset: 3px; transition: text-decoration-color .2s; }
.a26 a:hover { text-decoration-color: var(--a26-accent); }
.a26 :focus-visible { outline: 2px solid var(--a26-accent); outline-offset: 2px; }

/* 顶栏 */
.a26-top { position: absolute; z-index: 20; top: 0; left: 0; right: 0; height: calc(var(--a26-top) + env(safe-area-inset-top, 0px));
  padding: env(safe-area-inset-top, 0px) max(20px, env(safe-area-inset-right, 0px)) 0 max(20px, env(safe-area-inset-left, 0px));
  display: flex; align-items: center; gap: 16px; font-size: 13px; pointer-events: none;
  background: linear-gradient(var(--a26-canvas) 45%, color-mix(in oklab, var(--a26-canvas) 0%, transparent)); }
.a26-top > * { pointer-events: auto; }
.a26-brand { font-weight: 700; letter-spacing: .02em; text-decoration: none !important; }
.a26-top-meta { color: var(--a26-mute); }
.a26-index-btn { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; height: 34px; padding: 0 12px 0 14px; border-radius: 999px; border: 1px solid var(--a26-rule);
  background: color-mix(in oklab, var(--a26-card) 80%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); color: var(--a26-ink); font: inherit; font-size: 13px; cursor: pointer;
  transition: border-color .2s, transform .2s var(--a26-ease); }
.a26-index-btn:hover { border-color: var(--a26-accent); }
.a26-index-btn:active { transform: scale(.97); }
.a26-index-btn .cnt { font-family: var(--a26-mono); font-size: 12px; font-variant-numeric: tabular-nums; color: var(--a26-ink2); }
.a26-index-btn .cnt i { font-style: normal; color: var(--a26-mute); margin: 0 3px; }

/* 目录 */
.a26-index { position: absolute; inset: 0; z-index: 30; display: grid; place-items: start end; padding: calc(var(--a26-top) + 8px) max(16px, env(safe-area-inset-right, 0px)) 16px max(16px, env(safe-area-inset-left, 0px));
  background: color-mix(in oklab, var(--a26-canvas) 55%, transparent); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.a26-index-panel { width: min(560px, 100%); max-height: calc(100dvh - var(--a26-top) - 32px); overflow-y: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 10px;
  border-radius: 20px; background: var(--a26-card); box-shadow: var(--a26-shadow-hi); border: 1px solid var(--a26-rule); }
.a26-index-item { display: flex; align-items: baseline; gap: 12px; padding: 12px 14px; border-radius: 12px; border: 0; background: transparent; color: var(--a26-ink); font: inherit; font-size: 15px; text-align: left; cursor: pointer;
  transition: background .15s, transform .35s var(--a26-ease), opacity .35s ease; transition-delay: 0s, calc(var(--i) * 18ms), calc(var(--i) * 18ms); }
.a26-index-item:hover { background: color-mix(in oklab, var(--a26-accent) 9%, transparent); }
.a26-index-item.cur { background: color-mix(in oklab, var(--a26-accent) 14%, transparent); }
.a26-index-item .n { font-family: var(--a26-mono); font-size: 12px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }
.a26-index-item.me .n { color: var(--a26-accent); }
.a26-index-enter-active, .a26-index-leave-active { transition: opacity .25s ease; }
.a26-index-enter-active .a26-index-panel, .a26-index-leave-active .a26-index-panel { transition: transform .35s var(--a26-ease), opacity .25s ease; transform-origin: top right; }
.a26-index-enter-from, .a26-index-leave-to { opacity: 0; }
.a26-index-enter-from .a26-index-panel, .a26-index-leave-to .a26-index-panel { transform: translateY(-8px) scale(.97); opacity: 0; }
.a26-index-enter-from .a26-index-item { transform: translateY(6px); opacity: 0; }

/* 翻页容器 */
.a26-deck { position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scroll-snap-type: y mandatory; }
@media (pointer: coarse), (max-height: 640px) { .a26-deck { scroll-snap-type: y proximity; } }
.a26-slide { position: relative; min-height: 100dvh; scroll-snap-align: start; display: grid; align-content: center; overflow: clip;
  padding-top: calc(var(--a26-top) + env(safe-area-inset-top, 0px) + 16px); padding-bottom: calc(44px + env(safe-area-inset-bottom, 0px));
  padding-left: max(20px, env(safe-area-inset-left, 0px)); padding-right: max(20px, env(safe-area-inset-right, 0px)); }
@media (min-width: 1024px) { .a26-slide { padding-left: 64px; padding-right: 64px; } }

/* 跨页：主干 + 流动卡片 */
.a26-spread { position: relative; z-index: 1; width: 100%; max-width: 1180px; margin: 0 auto; display: grid; gap: 24px; min-width: 0; }
.a26-spread.split { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 64px; align-items: center; }
@media (max-width: 900px) { .a26-spread.split { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
.a26-anchor { display: grid; gap: 16px; align-content: start; min-width: 0; }
.a26-flow { display: grid; gap: 16px; min-width: 0; margin: 0; padding: 0; list-style: none; }
.a26-card { position: relative; background: var(--a26-card); border: 1px solid var(--a26-rule); border-radius: 20px; padding: 20px 22px; box-shadow: var(--a26-shadow); min-width: 0; margin: 0;
  transition: box-shadow .3s ease, transform .3s var(--a26-ease); }
@media (hover: hover) { .a26-card:hover { box-shadow: var(--a26-shadow-hi); transform: translateY(-2px); } }
.a26-card-h { margin: 0 0 14px; font-size: 13px; color: var(--a26-mute); }
.a26-card-h.row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; align-items: center; }

/* 背景大字：更深的一层，流动得更快 */
.a26-ghost { position: absolute; z-index: 0; right: -2vw; bottom: 4vh; font-weight: 900; font-size: clamp(140px, 24vw, 380px); line-height: .8; letter-spacing: -.05em; pointer-events: none; user-select: none;
  color: transparent; -webkit-text-stroke: 1.5px color-mix(in oklab, var(--a26-accent) 26%, transparent); white-space: nowrap; }
@media (max-width: 900px) { .a26-ghost { bottom: auto; top: 10vh; right: -6vw; font-size: 46vw; } }

/* 文字 */
.a26-chapter { margin: 0; display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--a26-accent); }
.a26-chapter::before { content: ""; width: 18px; height: 2px; border-radius: 2px; background: currentColor; }
.a26-h2 { margin: 0; font-weight: 750; font-size: clamp(28px, 3.4vw, 46px); line-height: 1.22; letter-spacing: -.01em; line-break: strict; word-break: keep-all; overflow-wrap: anywhere; }
.a26-cap { margin: 0; font-size: clamp(15px, 1.2vw, 17px); line-height: 1.8; color: var(--a26-ink2); max-width: 34em; }
.a26-note { margin: 0; font-size: 13px; line-height: 1.75; color: var(--a26-mute); max-width: 52em; }
.a26-hint { font-size: 13px; color: var(--a26-mute); }
.a26-hero-num { margin: 0; font-weight: 850; font-size: clamp(72px, 10vw, 136px); line-height: .85; letter-spacing: -.05em; color: var(--a26-accent); font-variant-numeric: tabular-nums; }

/* ---------- 滚动驱动的流动 ---------- */
@keyframes a26-flow {
  0% { translate: 0 calc(var(--d, 1) * var(--a26-travel)); opacity: 0; scale: .965; }
  26%, 74% { translate: 0 0; opacity: 1; scale: 1; }
  100% { translate: 0 calc(var(--d, 1) * var(--a26-travel) * -1); opacity: 0; scale: .985; }
}
@keyframes a26-anchor {
  0% { translate: 0 calc(var(--a26-travel) * .3); opacity: 0; }
  30%, 70% { translate: 0 0; opacity: 1; }
  100% { translate: 0 calc(var(--a26-travel) * -.3); opacity: 0; }
}
@keyframes a26-ghost {
  0% { translate: 0 calc(var(--a26-travel) * 2.2); opacity: 0; }
  35%, 65% { opacity: 1; }
  50% { translate: 0 0; }
  100% { translate: 0 calc(var(--a26-travel) * -2.2); opacity: 0; }
}
@supports (animation-timeline: view()) {
  .a26-slide { view-timeline: --a26-slide block; }
  .a26-anchor, .a26-flow > *, .a26-ghost { animation-timing-function: linear; animation-fill-mode: both; animation-timeline: --a26-slide; animation-range: cover 0% cover 100%; }
  .a26-anchor { animation-name: a26-anchor; }
  .a26-flow > * { animation-name: a26-flow; }
  .a26-ghost { animation-name: a26-ghost; }
  .a26-cover .a26-anchor { animation-name: none; }
}
/* 不支持滚动时间线的浏览器：进入视口时按顺序滑入 */
@supports not (animation-timeline: view()) {
  .a26-flow > *, .a26-ghost { transition: opacity .6s ease, translate .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 90ms); }
  .a26-js .a26-slide:not(.on) .a26-flow > * { opacity: 0; translate: 0 32px; }
  .a26-js .a26-slide:not(.on) .a26-ghost { opacity: 0; translate: 0 60px; }
}

/* ---------- 图表内部入场（进入视口后触发） ---------- */
.a26-grow { transform-origin: left center; transition: transform .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 45ms + 120ms); }
.a26-rise { transform-origin: bottom center; transition: transform .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 35ms + 120ms); }
.a26-js .a26-slide:not(.on) .a26-grow { transform: scaleX(0); }
.a26-js .a26-slide:not(.on) .a26-rise { transform: scaleY(0); }
.a26-js .a26-cal:not(.on) .a26-cal-month { opacity: 0; transform: translateY(10px) scale(.96); }
.a26-js .a26-clock:not(.on) .bar { transform: scale(.35); opacity: 0; }
.a26-js .a26-tl:not(.on) .a26-tl-bar { transform: scaleX(0); }
.a26-strata .layer { transform-origin: left center; transition: transform .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 70ms + 100ms); }
.a26-js .a26-slide:not(.on) .a26-strata .layer { transform: scaleX(.06); }
.a26-seg-part { transform-origin: left center; transition: transform .6s var(--a26-ease); transition-delay: calc(var(--i, 0) * 60ms + 100ms); }
.a26-js .a26-slide:not(.on) .a26-seg-part { transform: scaleX(0); }
.a26-table tbody tr { transition: opacity .5s ease, translate .6s var(--a26-ease); transition-delay: calc(var(--i, 0) * 40ms + 80ms); }
.a26-js .a26-slide:not(.on) .a26-table tbody tr { opacity: 0; translate: 12px 0; }

/* 封面 */
.a26-cover { align-content: stretch; grid-template-rows: 1fr auto; }
.a26-spread.cover { align-self: center; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); }
@media (max-width: 900px) { .a26-spread.cover { grid-template-columns: minmax(0, 1fr); } }
.a26-kicker { margin: 0; font-size: 14px; color: var(--a26-ink2); letter-spacing: .02em; }
.a26-cover-year { margin: 0; display: flex; font-weight: 850; font-size: clamp(96px, 12.5vw, 210px); line-height: .82; letter-spacing: -.06em; }
.a26-cover-year .digit { display: inline-block; animation: a26-digit .9s var(--a26-ease) both; animation-delay: calc(var(--i) * 70ms + 80ms); }
.a26-cover-year .digit:last-child { color: var(--a26-accent); }
@keyframes a26-digit { from { opacity: 0; transform: translateY(.28em) rotate(-4deg); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
.a26-cover-sub { margin: 0; font-size: clamp(17px, 1.6vw, 21px); color: var(--a26-ink2); }
.a26-cover-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.a26-card.fact { display: grid; gap: 4px; padding: 22px 24px; }
.a26-card.fact b { font-size: clamp(40px, 5vw, 64px); font-weight: 850; line-height: 1; letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.a26-card.fact span { font-size: 15px; color: var(--a26-ink2); }
.a26-cover .a26-flow > * { animation: a26-fact .8s var(--a26-ease) both; animation-delay: calc(var(--i) * 110ms + 350ms); }
@keyframes a26-fact { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@supports (animation-timeline: view()) {
  /* 封面卡片：载入时先滑入；之后随滚动流走 */
  .a26-cover .a26-flow > * { animation: a26-fact .8s var(--a26-ease) both, a26-flow linear both; animation-delay: calc(var(--i) * 110ms + 350ms), 0s;
    animation-timeline: auto, --a26-slide; animation-range: normal, cover 0% cover 100%; }
}
.a26-cover .a26-flow { align-content: center; }
.a26-cover .a26-flow > :nth-child(2) { margin-left: 12%; }
.a26-cover .a26-flow > :nth-child(3) { margin-left: 4%; }
@media (max-width: 900px) { .a26-cover .a26-flow > :nth-child(n) { margin-left: 0; } }
.a26-skyline { position: relative; z-index: 1; margin: 28px auto 0; width: 100%; max-width: 1180px; display: grid; gap: 8px; }
.a26-skyline svg { display: block; width: 100%; height: clamp(48px, 9vh, 96px); animation: a26-sky 1.6s var(--a26-ease) .5s both; }
.a26-skyline rect { fill: color-mix(in oklab, var(--a26-accent) 40%, var(--a26-dim)); }
.a26-skyline rect.peak { fill: var(--a26-accent); }
.a26-skyline figcaption { font-size: 12px; color: var(--a26-mute); }
@keyframes a26-sky { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }

/* 按钮 */
.a26-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 44px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--a26-ink); background: var(--a26-ink); color: var(--a26-canvas) !important;
  font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; text-decoration: none !important; white-space: nowrap; transition: transform .2s var(--a26-ease), background .2s, border-color .2s; }
.a26-btn.ghost { background: transparent; color: var(--a26-ink) !important; border-color: var(--a26-rule); }
.a26-btn:not(:disabled):hover { border-color: var(--a26-accent); }
.a26-btn:not(.ghost):not(:disabled):hover { background: var(--a26-accent); }
.a26-btn:active { transform: scale(.97); }
.a26-btn:disabled { opacity: .5; cursor: default; }

/* 表单式列表 */
.a26-sheet > div { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: 14px; padding: 13px 0; border-bottom: 1px solid var(--a26-rule); }
.a26-sheet > div:first-child { padding-top: 2px; }
.a26-sheet > div:last-child { border-bottom: 0; padding-bottom: 2px; }
.a26-sheet dt { font-size: 13px; color: var(--a26-mute); padding-top: 4px; }
.a26-sheet dd { margin: 0; font-size: clamp(15px, 1.25vw, 17px); line-height: 1.7; color: var(--a26-ink2); }
.a26-sheet dd b { color: var(--a26-ink); font-size: 1.3em; font-weight: 800; font-variant-numeric: tabular-nums; }
@media (max-width: 520px) { .a26-sheet > div { grid-template-columns: minmax(0, 1fr); gap: 0; } }

/* 总览表 */
.a26-table { width: 100%; border-collapse: collapse; font-size: clamp(15px, 1.25vw, 17px); }
.a26-table th { font-weight: 500; font-size: 12px; color: var(--a26-mute); padding: 0 10px 10px 0; text-align: left; }
.a26-table td { padding: 10px 10px 10px 0; border-top: 1px solid var(--a26-rule); color: var(--a26-ink2); }
.a26-table .num { text-align: right; font-variant-numeric: tabular-nums; }
.a26-table td.strong { color: var(--a26-ink); font-weight: 750; }
.a26-table .chg { display: inline-block; min-width: 4.2em; padding: 2px 8px; border-radius: 999px; font-size: 13px; background: var(--a26-h0); color: var(--a26-ink2); }
.a26-table .chg.up { background: color-mix(in oklab, var(--a26-accent) 14%, transparent); color: var(--a26-accent); }

/* 横向条 */
.a26-hbars { display: grid; gap: 10px; }
.a26-hbars .row { display: grid; grid-template-columns: 5.5em minmax(0, 1fr) 3em; align-items: center; gap: 12px; font-size: 14px; }
.a26-hbars.wide .row { grid-template-columns: 8.5em minmax(0, 1fr) 3em; }
.a26-hbars .lab { color: var(--a26-ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.a26-hbars .track { height: 10px; background: var(--a26-h0); border-radius: 999px; overflow: hidden; }
.a26-hbars .track i { display: block; height: 100%; background: var(--a26-bar); border-radius: 999px; }
.a26-hbars .row.hl .track i, .a26-hbars .track i.accent { background: var(--a26-accent); }
.a26-hbars .row.hl .lab { color: var(--a26-ink); font-weight: 650; }
.a26-hbars .val { text-align: right; font-variant-numeric: tabular-nums; color: var(--a26-ink); }

/* 成对条（翻译） */
.a26-pairs { display: grid; gap: 11px; }
.a26-pairs .row { display: grid; grid-template-columns: 3.5em minmax(0, 1fr); gap: 12px; align-items: center; }
.a26-pairs .lab { font-size: 14px; color: var(--a26-ink2); }
.a26-pairs .bars { display: grid; gap: 3px; }
.a26-pairs .track { display: flex; align-items: center; gap: 8px; height: 10px; }
.a26-pairs .track i { display: block; height: 100%; min-width: 3px; border-radius: 999px; }
.a26-pairs .track em { font-style: normal; font-size: 12px; color: var(--a26-ink2); font-variant-numeric: tabular-nums; }
.a26 i.dim { background: var(--a26-dim); }
.a26 i.accent { background: var(--a26-accent); }
.a26-legend { display: inline-flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: var(--a26-ink2); }
.a26-legend span { display: inline-flex; align-items: center; gap: 6px; }
.a26-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }

/* 对比大数 */
.a26-vs .pair { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px 44px; margin-bottom: 10px; }
.a26-vs .pair span { display: grid; gap: 4px; font-size: 14px; color: var(--a26-ink2); }
.a26-vs .pair b { font-size: clamp(54px, 6.5vw, 88px); font-weight: 850; line-height: .9; letter-spacing: -.045em; color: var(--a26-ink); }
.a26-vs .pair b.accent { color: var(--a26-accent); }

/* 投票人分层 */
.a26-card.a26-strata { display: flex; flex-direction: column; gap: 3px; padding: 10px; height: min(54vh, 430px); }
.a26-strata .layer { flex-basis: 0; display: flex; justify-content: space-between; align-items: center; padding: 0 16px; min-height: 30px; font-size: 14px; border-radius: 10px; }
.a26-strata .val { font-weight: 800; font-size: clamp(16px, 1.8vw, 22px); font-variant-numeric: tabular-nums; }
.a26-strata .s0 { background: var(--a26-h5); color: #fff; } .a26-strata .s1 { background: var(--a26-h4); color: #fff; }
.a26-strata .s2 { background: var(--a26-h3); color: #fff; } .a26-strata .s3 { background: var(--a26-h2); color: var(--a26-ink); }
.a26-strata .s4 { background: var(--a26-h1); color: var(--a26-ink); }
html.dark .a26-strata .s0, html.dark .a26-strata .s1, html.dark .a26-strata .s2 { color: #0c0d0f; }
html.dark .a26-strata .s3, html.dark .a26-strata .s4 { color: #fff; }

/* 年份柱 */
.a26-cols { display: flex; align-items: flex-end; gap: 5px; height: 160px; }
.a26-cols .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 100%; gap: 6px; min-width: 0; }
.a26-cols .col i { display: block; width: 100%; max-width: 22px; background: var(--a26-bar); border-radius: 6px 6px 2px 2px; }
.a26-cols .col i.accent { background: var(--a26-accent); }
.a26-cols .col em { font-style: normal; font-family: var(--a26-mono); font-size: 10.5px; color: var(--a26-mute); }

/* 列表 */
.a26-list { list-style: none; margin: 0; padding: 0; display: grid; counter-reset: a26; }
.a26-list li { counter-increment: a26; display: grid; grid-template-columns: 1.6em minmax(0, 1fr) auto 3.2em; gap: 10px; align-items: baseline; padding: 10px 8px; margin: 0 -8px; border-radius: 10px; font-size: 15px; transition: background .15s; }
.a26-list li + li { border-top: 1px solid var(--a26-rule); }
.a26-list li:hover { background: color-mix(in oklab, var(--a26-accent) 7%, transparent); }
.a26-list li::before { content: counter(a26); font-size: 12px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }
.a26-list li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.a26-list .meta { font-size: 12px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }
.a26-list .num { text-align: right; font-weight: 750; font-variant-numeric: tabular-nums; }
.a26-list.big li { font-size: clamp(16px, 1.4vw, 18px); padding: 12px 8px; }

/* 个人：年代分段条 */
.a26-seg { display: flex; gap: 3px; height: 46px; margin-bottom: 12px; }
.a26-seg-part { display: flex; align-items: center; padding: 0 10px; min-width: 0; border-radius: 10px; font-size: 13px; }
.a26-seg-part.empty { display: none; }
.a26 .s0 { --c: var(--a26-h5); } .a26 .s1 { --c: var(--a26-h4); } .a26 .s2 { --c: var(--a26-h3); } .a26 .s3 { --c: var(--a26-h2); } .a26 .s4 { --c: var(--a26-h1); }
.a26-seg-part { background: var(--c); color: #fff; }
.a26-seg-part.s3, .a26-seg-part.s4 { color: var(--a26-ink); }
html.dark .a26-seg-part.s0, html.dark .a26-seg-part.s1, html.dark .a26-seg-part.s2 { color: #0c0d0f; }
html.dark .a26-seg-part.s3, html.dark .a26-seg-part.s4 { color: #fff; }
.a26-legend i.s0, .a26-legend i.s1, .a26-legend i.s2, .a26-legend i.s3, .a26-legend i.s4 { background: var(--c); }

/* 新词：每个词一张卡，深度错开 */
.a26-words { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); align-items: start; }
.a26-words .a26-card { display: grid; gap: 6px; padding: 22px 24px; }
.a26-words .w { font-weight: 850; font-size: calc(var(--s) * clamp(40px, 4.2vw, 62px)); line-height: 1.05; letter-spacing: -.02em; white-space: nowrap; }
.a26-words .m { font-size: 13px; color: var(--a26-ink2); }
.a26-words .k { font-size: 12.5px; color: var(--a26-mute); }
.a26-words .k b { color: var(--a26-accent); font-weight: 750; }
.a26-words .a26-card:nth-child(even) { margin-top: 28px; }
@media (max-width: 600px) { .a26-words .a26-card:nth-child(even) { margin-top: 0; } }

/* 说明页 */
.a26-method { padding-left: 2.2em !important; display: grid; gap: 10px; color: var(--a26-ink2); font-size: 15px; line-height: 1.7; }
.a26-end-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.a26-center { display: grid; justify-items: center; }
.a26-clockcard { display: grid; grid-template-columns: minmax(0, 230px) minmax(0, 1fr); gap: 20px; align-items: center; }
.a26-clockcard .a26-clock { max-width: 230px; }
@media (max-width: 520px) { .a26-clockcard { grid-template-columns: minmax(0, 1fr); justify-items: center; } }

@media (max-width: 600px) {
  .a26-top-meta { display: none; }
  .a26-slide { padding-bottom: calc(60px + env(safe-area-inset-bottom, 0px)); }
  .a26-card { padding: 16px 16px; border-radius: 16px; }
  .a26-card.a26-strata { height: 340px; }
  .a26-clock { max-width: 260px; }
}

@media (prefers-reduced-motion: reduce) {
  .a26 *, .a26 *::before { animation: none !important; transition: none !important; }
  .a26-js .a26-slide:not(.on) .a26-grow, .a26-js .a26-slide:not(.on) .a26-rise, .a26-js .a26-slide:not(.on) .a26-seg-part,
  .a26-js .a26-slide:not(.on) .a26-strata .layer, .a26-js .a26-clock:not(.on) .bar, .a26-js .a26-tl:not(.on) .a26-tl-bar,
  .a26-js .a26-cal:not(.on) .a26-cal-month, .a26-js .a26-slide:not(.on) .a26-table tbody tr { transform: none; opacity: 1; translate: none; }
  .a26-js .a26-slide:not(.on) .a26-flow > *, .a26-js .a26-slide:not(.on) .a26-ghost { opacity: 1; translate: none; }
}
</style>
