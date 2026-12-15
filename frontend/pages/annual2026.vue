<template>
  <div class="a26" :class="{ 'a26-js': jsReady }">
    <header class="a26-top">
      <NuxtLink to="/" class="a26-brand">SCPPER-CN</NuxtLink>
      <span class="a26-top-meta">2026 年度档案 · 演示版</span>
      <span class="a26-top-count" aria-hidden="true">{{ pad(active + 1) }}<i>/</i>{{ pad(slides.length || 1) }}</span>
    </header>
    <div class="a26-progress" aria-hidden="true"><i :style="{ transform: `scaleX(${slides.length ? (active + 1) / slides.length : 0})` }" /></div>

    <nav class="a26-rail" aria-label="章节">
      <button
        v-for="(s, i) in slides"
        :key="s.id"
        type="button"
        :class="{ cur: i === active, me: s.chapter === 'me' }"
        :aria-current="i === active ? 'step' : undefined"
        @click="go(i)"
      >
        <span class="lab">{{ s.label }}</span><i />
      </button>
    </nav>

    <main ref="deckRef" class="a26-deck">
      <div v-if="!site" class="a26-slide on" data-slide id="unavailable" data-label="暂不可用">
        <div class="a26-in"><h1 class="a26-h2">年度数据暂时无法加载，请稍后刷新。</h1></div>
      </div>

      <template v-else>
        <!-- 封面 -->
        <section id="cover" data-slide data-label="封面" data-chapter="site" class="a26-slide a26-cover" :class="on('cover')">
          <div class="a26-in a26-cover-grid">
            <div class="a26-cover-main">
            <div class="a26-meta"><span>SCPPER-CN · 年度档案</span><span>编号 2026 · 数据截至 {{ site.asOf.slice(5).replace('-', ' 月 ') }} 日</span></div>
            <div class="a26-cover-title">
              <span class="a26-cover-year"><span class="a26-r">2026</span></span>
              <h1 class="a26-cover-h"><span class="a26-r">世界变宽了。</span></h1>
              <span class="a26-stamp a26-cover-stamp">已解密</span>
            </div>
            <p class="a26-lede">
              这一年，中文站多了 <b>{{ fmtInt(site.totals.liveTranslations[1]) }}</b> 篇仍然在站的译作，<b>{{ fmtInt(site.totals.newUsers[1]) }}</b> 个新名字第一次出现，
              而四成选票仍然投给了往年的档案。这份档案记录谁来了、谁回应了谁，以及哪些旧页面一直有人读。
            </p>
            <ClientOnly>
              <Annual2026UserPicker :busy="userLoading" :message="userError" :my-wid="myWid" @pick="pickUser" />
            </ClientOnly>
            <div class="a26-cover-foot">
              <button type="button" class="a26-btn ghost" @click="go(1)">先看全站 ↓</button>
              <span class="a26-hint">滚动、轻扫，或按 ↓ / 空格翻页</span>
            </div>
            </div>
            <figure class="a26-cover-art" aria-hidden="true">
              <Annual2026Calendar :start="site.calendar.start" :values="site.calendar.votes" compact />
              <figcaption>2026 年每一天的投票，颜色越深票越多</figcaption>
            </figure>
          </div>
        </section>

        <!-- 个人章节 -->
        <template v-if="me">
          <section id="me" data-slide data-label="你的 2026" data-chapter="me" class="a26-slide" :class="on('me')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me') }} · 个人档案</span><span>{{ me.name }}</span></div>
              <h2 class="a26-h2"><span class="a26-r">{{ me.name }} 的 2026</span></h2>
              <p class="a26-lede">
                <template v-if="me.since">你第一次出现在 SCPPER 的记录里，是 {{ me.since }} 年。</template>
                今年你在 <b>{{ fmtInt(me.activeDays || 0) }}</b> 天里留下了记录。
              </p>
              <div class="a26-stats">
                <div v-if="me.votes" class="a26-stat"><span class="k">投票</span><Annual2026Num class="v" :value="me.votes.n" :active="isOn('me')" /><span class="d">分布在 {{ me.votes.days }} 天</span></div>
                <div v-if="me.forum" class="a26-stat"><span class="k">论坛发言</span><Annual2026Num class="v" :value="me.forum.posts" :active="isOn('me')" /><span class="d">开了 {{ me.forum.threads }} 个新帖</span></div>
                <div v-if="me.edits" class="a26-stat"><span class="k">页面编辑</span><Annual2026Num class="v" :value="me.edits.n" :active="isOn('me')" /><span class="d">涉及 {{ me.edits.pages }} 个页面</span></div>
                <div v-if="me.author" class="a26-stat"><span class="k">署名作品</span><Annual2026Num class="v" :value="me.author.works" :active="isOn('me')" /><span class="d">原创 {{ me.author.originals }} · 翻译 {{ me.author.translations }}</span></div>
              </div>
            </div>
          </section>

          <section v-if="meCal" id="me-calendar" data-slide data-label="你的日历" data-chapter="me" class="a26-slide" :class="on('me-calendar')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me-calendar') }} · 个人档案</span><span>投票 + 发言 + 编辑</span></div>
              <h2 class="a26-h2"><span class="a26-r">你的一年，按天展开</span></h2>
              <p class="a26-sub">
                最长连续活跃 <b>{{ me.streak }}</b> 天<template v-if="me.peak">；最忙的一天是 <b>{{ dayLabel(site.calendar.start, me.peak.day) }}</b>，那天留下了 {{ me.peak.n }} 条记录</template>。
              </p>
              <Annual2026Calendar :start="site.calendar.start" :values="meCal" unit="条记录" :active="isOn('me-calendar')" />
            </div>
          </section>

          <section v-if="me.votes?.eras" id="me-eras" data-slide data-label="你读的年代" data-chapter="me" class="a26-slide" :class="on('me-eras')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me-eras') }} · 个人档案</span><span>按被投页面的发表年份</span></div>
              <h2 class="a26-h2"><span class="a26-r">{{ (me.votes.oldShare || 0) >= 0.5 ? '你常常翻旧档案' : '你更多在追新作' }}</span></h2>
              <div class="a26-big-line">
                <Annual2026Num class="huge" format="pct0" :value="me.votes.oldShare || 0" :active="isOn('me-eras')" />
                <p class="a26-sub">你投过票的页面里，这么多写于 2026 年以前。<br>全站的中位数是 {{ fmtPct(me.votes.siteOldMedian, 0) }}。</p>
              </div>
              <div class="a26-seg" role="img" :aria-label="eraAria">
                <span v-for="(e, i) in me.votes.eras" :key="e[0]" class="a26-seg-part" :style="{ flexGrow: e[1], background: `var(--a26-h${5 - i})` }" :class="{ empty: !e[1] }">
                  <b v-if="eraShare(e[1]) >= 0.09">{{ fmtPct(eraShare(e[1]), 0) }}</b>
                </span>
              </div>
              <div class="a26-legend">
                <span v-for="(e, i) in me.votes.eras" :key="e[0]"><i :style="{ background: `var(--a26-h${5 - i})` }" />{{ e[0] }} · {{ e[1] }}</span>
              </div>
              <p v-if="me.votes.oldest" class="a26-note">你今年投过的最老的作品：
                <NuxtLink :to="`/page/${me.votes.oldest.wid}`">{{ me.votes.oldest.title }}</NuxtLink>，写于 {{ me.votes.oldest.year }} 年。</p>
            </div>
          </section>

          <section v-if="me.votes" id="me-votes" data-slide data-label="你的选票" data-chapter="me" class="a26-slide" :class="on('me-votes')">
            <div class="a26-in a26-two">
              <div>
                <div class="a26-meta"><span>{{ code('me-votes') }} · 个人档案</span><span>只统计作品页</span></div>
                <h2 class="a26-h2"><span class="a26-r">你把 {{ fmtInt(me.votes.up) }} 张赞票给了这些作品</span></h2>
                <p class="a26-sub">
                  另有 {{ fmtInt(me.votes.down) }} 张反对票。
                  <template v-if="me.votes.orig != null">原创 {{ fmtInt(me.votes.orig) }} 篇、译作 {{ fmtInt(me.votes.transl || 0) }} 篇<template v-if="(me.votes.transl || 0) >= 5 && (me.votes.orig || 0) >= 5">，两边都在读。</template><template v-else>。</template></template>
                </p>
              </div>
              <div v-if="me.votes.cats" class="a26-hbars">
                <div v-for="c in me.votes.cats" :key="c[0]" class="row">
                  <span class="lab">{{ c[0] }}</span>
                  <span class="track"><i class="a26-grow" :style="{ width: `${(c[1] / catMax) * 100}%` }" /></span>
                  <span class="val">{{ c[1] }}</span>
                </div>
              </div>
            </div>
          </section>

          <section v-if="me.forum" id="me-forum" data-slide data-label="你的发言" data-chapter="me" class="a26-slide" :class="on('me-forum')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me-forum') }} · 个人档案</span><span>论坛</span></div>
              <h2 class="a26-h2"><span class="a26-r">{{ me.forum.firstResp > 0 ? `${me.forum.firstResp} 个讨论的第一声回应，来自你` : `你在论坛留下了 ${me.forum.posts} 条发言` }}</span></h2>
              <div class="a26-stats">
                <div class="a26-stat"><span class="k">发言</span><Annual2026Num class="v" :value="me.forum.posts" :active="isOn('me-forum')" /><span class="d">{{ fmtPct(me.forum.topCatShare, 0) }} 在「{{ me.forum.topCat }}」</span></div>
                <div class="a26-stat"><span class="k">收到的直接回复</span><Annual2026Num class="v" :value="me.forum.replies" :active="isOn('me-forum')" /><span class="d">来自其他用户</span></div>
                <div class="a26-stat"><span class="k">第一声回应</span><Annual2026Num class="v" :value="me.forum.firstResp" :active="isOn('me-forum')" /><span class="d">别人开的帖子里，你最先回应</span></div>
                <div class="a26-stat"><span class="k">最常发言的时刻</span><span class="v">{{ me.forum.peakHour }}:00</span><span class="d">全站高峰是 {{ siteForumPeak }}:00</span></div>
              </div>
            </div>
          </section>

          <section v-if="me.author" id="me-works" data-slide data-label="你的作品" data-chapter="me" class="a26-slide" :class="on('me-works')">
            <div class="a26-in a26-two">
              <div>
                <div class="a26-meta"><span>{{ code('me-works') }} · 个人档案</span><span>2026 年署名</span></div>
                <h2 class="a26-h2"><span class="a26-r">{{ me.author.supporters > 0 ? `${fmtInt(me.author.supporters)} 位读者为你的作品投过赞票` : '你今年留下了署名作品' }}</span></h2>
                <p class="a26-sub">
                  今年署名 {{ me.author.works }} 篇，目前仍在站 {{ me.author.live }} 篇。
                  <template v-if="me.author.supNewShare != null && me.author.supporters >= 10">支持者里 {{ fmtPct(me.author.supNewShare, 0) }} 是今年新来的人。</template>
                  <template v-if="me.author.citedBy > 0">另有 {{ me.author.citedBy }} 篇他人的新作链接了你的原创。</template>
                </p>
              </div>
              <ol v-if="me.author.top.length" class="a26-list">
                <li v-for="w in me.author.top" :key="w.wid">
                  <NuxtLink :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink>
                  <span class="meta">{{ w.kind === 'original' ? '原创' : '翻译' }}</span>
                  <span class="num">{{ w.rating > 0 ? '+' : '' }}{{ w.rating }}</span>
                </li>
              </ol>
            </div>
          </section>

          <section v-if="me.edits || (me.reencounter || 0) > 0" id="me-care" data-slide data-label="你的足迹" data-chapter="me" class="a26-slide" :class="on('me-care')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me-care') }} · 个人档案</span><span>编辑与重逢</span></div>
              <h2 class="a26-h2"><span class="a26-r">{{ (me.edits?.maint || 0) > 0 ? `作者之外，你还照看过 ${me.edits!.maint} 篇作品` : (me.reencounter || 0) > 0 ? `隔了一个月，你又回到了 ${me.reencounter} 个页面` : `你编辑过 ${me.edits?.pages || 0} 个页面` }}</span></h2>
              <div class="a26-stats">
                <div v-if="me.edits" class="a26-stat"><span class="k">编辑次数</span><Annual2026Num class="v" :value="me.edits.n" :active="isOn('me-care')" /><span class="d">{{ me.edits.pages }} 个页面</span></div>
                <div v-if="me.edits" class="a26-stat"><span class="k">他人作品的正文修订</span><Annual2026Num class="v" :value="me.edits.maint" :active="isOn('me-care')" /><span class="d">篇作品</span></div>
                <div class="a26-stat"><span class="k">重逢</span><Annual2026Num class="v" :value="me.reencounter || 0" :active="isOn('me-care')" /><span class="d">相隔 30 天以上再次讨论或编辑</span></div>
              </div>
            </div>
          </section>

          <section v-if="me.newcomer" id="me-new" data-slide data-label="你的第一年" data-chapter="me" class="a26-slide" :class="on('me-new')">
            <div class="a26-in">
              <div class="a26-meta"><span>{{ code('me-new') }} · 个人档案</span><span>新人旅程</span></div>
              <h2 class="a26-h2"><span class="a26-r">{{ newcomerHead }}</span></h2>
              <ol class="a26-journey">
                <li><b>{{ me.newcomer.first.slice(5).replace('-', ' 月 ') }} 日</b><span>第一次留下记录：{{ FIRST_TYPE_LABEL[me.newcomer.type || ''] || '一次活动' }}</span></li>
                <li v-if="me.newcomer.daysToPost != null"><b>第 {{ me.newcomer.daysToPost }} 天</b><span>第一次在论坛发言</span></li>
                <li v-if="me.newcomer.daysToWork != null"><b>第 {{ me.newcomer.daysToWork }} 天</b><span>第一篇署名作品发布</span></li>
              </ol>
              <p class="a26-note">今年和你一样第一次出现的，有 {{ fmtInt(site.newcomers.n) }} 人。</p>
            </div>
          </section>
        </template>

        <!-- 全站章节 -->
        <section id="scale" data-slide data-label="年度刻度" data-chapter="site" class="a26-slide" :class="on('scale')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('scale') }} · 全站</span><span>1 月 1 日 – 12 月 14 日，与 2025 年同期相比</span></div>
            <h2 class="a26-h2"><span class="a26-r">先看一眼这一年的刻度</span></h2>
            <div class="a26-stats six">
              <div v-for="t in totals" :key="t.k" class="a26-stat">
                <span class="k">{{ t.k }}</span>
                <Annual2026Num class="v" :value="t.v[1]" :active="isOn('scale')" />
                <span class="d">2025 年 {{ fmtInt(t.v[0]) }} · {{ fmtGrowth(t.v[0], t.v[1]) }}</span>
              </div>
            </div>
            <p class="a26-note">投票、修订都按页面去重；作品只计截至今天仍在站的。2025 年 9 月以前，发布后很快被删的页面没被收录，所以这里不比较"新发表数"。</p>
          </div>
        </section>

        <section id="rhythm" data-slide data-label="一年的节奏" data-chapter="site" class="a26-slide" :class="on('rhythm')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('rhythm') }} · 全站</span><span>每日投票数</span></div>
            <h2 class="a26-h2"><span class="a26-r">{{ site.calendar.votes.length }} 天里，没有一天没人投票</span></h2>
            <p class="a26-sub">全年最热的一天是 <b>{{ dayLabel(site.calendar.start, peakIdx) }}</b>，{{ fmtInt(site.calendar.votes[peakIdx]) }} 票。红框标出的日子各有注释，点开看看。</p>
            <Annual2026Calendar :start="site.calendar.start" :values="site.calendar.votes" :notes="site.calendar.notes" unit="票" :active="isOn('rhythm')" />
          </div>
        </section>

        <section id="translation" data-slide data-label="翻译浪潮" data-chapter="site" class="a26-slide" :class="on('translation')">
          <div class="a26-in a26-two">
            <div>
              <div class="a26-meta"><span>{{ code('translation') }} · 全站</span><span>各语种译作发表数</span></div>
              <h2 class="a26-h2"><span class="a26-r">今年最大的变化：更多世界被翻译了进来</span></h2>
              <p class="a26-sub">
                仍在站的译作从 {{ fmtInt(site.totals.liveTranslations[0]) }} 篇到 {{ fmtInt(site.totals.liveTranslations[1]) }} 篇。
                日语译作涨了近七倍；SCP-9000 系列译作 {{ site.translation.series10[0] }} → {{ site.translation.series10[1] }} 篇；
                二次翻译 {{ site.translation.retranslation[0] }} → {{ site.translation.retranslation[1] }} 篇；译者 {{ site.translation.translators[0] }} → {{ site.translation.translators[1] }} 人。
              </p>
              <span class="a26-stamp big">{{ fmtGrowth(site.totals.liveTranslations[0], site.totals.liveTranslations[1]) }}</span>
            </div>
            <div class="a26-pairs">
              <div class="a26-legend"><span><i class="dim" />2025</span><span><i class="data" />2026</span></div>
              <div v-for="b in site.translation.branches" :key="b.key" class="row">
                <span class="lab">{{ b.label }}</span>
                <span class="bars">
                  <span class="track"><i class="a26-grow dim" :style="{ width: `${(b.y2025 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2025) }}</em></span>
                  <span class="track"><i class="a26-grow data" :style="{ width: `${(b.y2026 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2026) }}</em></span>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="exposure" data-slide data-label="票与篇" data-chapter="site" class="a26-slide" :class="on('exposure')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('exposure') }} · 全站</span><span>发布后 30 天内的票数中位</span></div>
            <h2 class="a26-h2"><span class="a26-r">译作占了新作的四成，选票却没有跟上</span></h2>
            <div class="a26-versus">
              <div>
                <Annual2026Num class="huge" :value="site.exposure.original.median" :active="isOn('exposure')" />
                <span class="k">原创 · {{ fmtInt(site.exposure.original.n) }} 篇</span>
                <span class="a26-vbar"><i class="a26-grow data" style="width:100%" /></span>
              </div>
              <div>
                <Annual2026Num class="huge muted" :value="site.exposure.translation.median" :active="isOn('exposure')" />
                <span class="k">译作 · {{ fmtInt(site.exposure.translation.n) }} 篇</span>
                <span class="a26-vbar"><i class="a26-grow dim" :style="{ width: `${(site.exposure.translation.median / site.exposure.original.median) * 100}%` }" /></span>
              </div>
            </div>
            <p class="a26-note">只统计 1–10 月发表、至今仍在站的作品；95% 区间：原创 {{ site.exposure.original.ci[0] }}–{{ site.exposure.original.ci[1] }}，译作 {{ site.exposure.translation.ci[0] }}–{{ site.exposure.translation.ci[1] }}。读者可能早在原站读过，这不等于"没人看"。</p>
          </div>
        </section>

        <section id="cohorts" data-slide data-label="谁在投票" data-chapter="site" class="a26-slide" :class="on('cohorts')">
          <div class="a26-in a26-two">
            <div>
              <div class="a26-meta"><span>{{ code('cohorts') }} · 全站</span><span>按投票者第一次留下记录的年份</span></div>
              <h2 class="a26-h2"><span class="a26-r">过半选票，来自最近两年才出现的人</span></h2>
              <p class="a26-sub">2026 年的 {{ fmtInt(site.totals.votes[1]) }} 张选票里，<b>{{ fmtPct(site.cohortRecentShare) }}</b> 由 2025、2026 年第一次留下记录的人投出。新来的人，已经是这里的大多数。</p>
            </div>
            <div class="a26-strata" role="img" :aria-label="strataAria">
              <div v-for="(c, i) in strata" :key="c.label" class="layer" :style="{ flexGrow: c.share, background: `var(--a26-h${5 - i})`, '--d': `${i * 90}ms` }" :class="{ dark: i < 2 }">
                <span class="lab">{{ c.label }} 年加入</span><span class="val">{{ fmtPct(c.share) }}</span>
              </div>
            </div>
          </div>
        </section>

        <section id="archive" data-slide data-label="常青档案" data-chapter="site" class="a26-slide" :class="on('archive')">
          <div class="a26-in a26-two">
            <div>
              <div class="a26-meta"><span>{{ code('archive') }} · 全站</span><span>2026 年的选票投给了哪一年的页面</span></div>
              <h2 class="a26-h2"><span class="a26-r">旧档案没有沉睡</span></h2>
              <p class="a26-sub"><b>{{ fmtPct(site.archive.oldShare) }}</b> 的选票投给了往年的页面，{{ fmtPct(site.archive.fiveYearShare, 0) }} 投给了五年以上的老页面。去年这一比例是 {{ fmtPct(site.archive.oldShare2025) }}：它们一直是常青树。</p>
              <div class="a26-cols" aria-hidden="true">
                <span v-for="y in archYears" :key="y.year" class="col" :title="`${y.year}：${fmtInt(y.votes)} 票`">
                  <i class="a26-rise" :style="{ height: `${(y.votes / archMax) * 100}%` }" /><em>{{ String(y.year).slice(2) }}</em>
                </span>
              </div>
            </div>
            <div>
              <p class="a26-list-h">2020 年以前的页面，今年收到最多新票</p>
              <ol class="a26-list">
                <li v-for="e in site.archive.evergreen" :key="e.title">
                  <NuxtLink v-if="e.wid" :to="`/page/${e.wid}`">{{ e.title }}</NuxtLink><span v-else>{{ e.title }}</span>
                  <span class="meta">{{ e.year }}</span><span class="num">{{ fmtInt(e.votes) }}</span>
                </li>
              </ol>
              <p class="a26-note">逐月看是稳定流入，没有尖峰。</p>
            </div>
          </div>
        </section>

        <section id="newcomers" data-slide data-label="新来的人" data-chapter="site" class="a26-slide" :class="on('newcomers')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('newcomers') }} · 全站</span><span>2026 年第一次留下记录的用户</span></div>
            <h2 class="a26-h2"><span class="a26-r">{{ fmtInt(site.newcomers.n) }} 个新名字</span></h2>
            <div class="a26-funnel">
              <div v-for="(f, i) in funnel" :key="f.k" class="step" :style="{ '--w': `${(f.v / site.newcomers.n) * 100}%`, '--d': `${i * 120}ms` }">
                <span class="bar"><i class="a26-grow" /></span>
                <Annual2026Num class="v" :value="f.v" :active="isOn('newcomers')" />
                <span class="k">{{ f.k }}</span>
              </div>
            </div>
            <p class="a26-sub">
              1–5 月来的人里，<b>{{ fmtPct(site.newcomers.returned) }}</b> 在之后三个月内又回来了（去年同口径 {{ fmtPct(site.newcomers.returned2025) }}）。
              今年多的是人数，回来的比例和去年差不多。
            </p>
          </div>
        </section>

        <section id="forum" data-slide data-label="谁接住留言" data-chapter="site" class="a26-slide" :class="on('forum')">
          <div class="a26-in a26-two">
            <div>
              <div class="a26-meta"><span>{{ code('forum') }} · 全站</span><span>2026 年新开的帖子</span></div>
              <h2 class="a26-h2"><span class="a26-r">草稿发出去，两小时就有人回</span></h2>
              <p class="a26-sub">草稿与批判区 <b>{{ fmtPct(site.forum.critique.rate, 0) }}</b> 的新帖在 7 天内收到了他人回应，等待时间的中位数是 {{ site.forum.critique.waitH.toFixed(1) }} 小时。截至今天仍有 {{ fmtInt(site.forum.critique.unanswered) }} 帖没有等到回应。</p>
              <div class="a26-hbars">
                <div v-for="r in forumRows" :key="r.section" class="row">
                  <span class="lab">{{ r.section.replace('帮助：', '') }}</span>
                  <span class="track"><i class="a26-grow" :style="{ width: `${r.rate * 100}%` }" /></span>
                  <span class="val">{{ fmtPct(r.rate, 0) }}</span>
                </div>
              </div>
            </div>
            <div class="a26-center">
              <Annual2026Clock :hours="site.forum.hours" :active="isOn('forum')" center-label="全站发言最多的时刻" />
            </div>
          </div>
        </section>

        <section id="contests" data-slide data-label="竞赛之年" data-chapter="site" class="a26-slide" :class="on('contests')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('contests') }} · 全站</span><span>参赛作品 ≥ 10 篇的竞赛</span></div>
            <h2 class="a26-h2"><span class="a26-r">一年里，竞赛几乎没有停过</span></h2>
            <Annual2026Timeline :items="site.contests" :active="isOn('contests')" />
            <p class="a26-note">竞赛稿更少被删（老作者 {{ fmtPct(site.contestStrata.veteran[0]) }} 对 {{ fmtPct(site.contestStrata.veteran[1]) }}），在站作品的评分中位数却和非竞赛稿相当。这是相关，不是因果。</p>
          </div>
        </section>

        <section id="first-works" data-slide data-label="第一篇" data-chapter="site" class="a26-slide" :class="on('first-works')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('first-works') }} · 全站</span><span>2026 年首次署名的作者</span></div>
            <h2 class="a26-h2"><span class="a26-r">写下第一篇，是最难的一步</span></h2>
            <p class="a26-sub">今年有 <b>{{ fmtInt(site.firstWorks.debutAuthors) }}</b> 位作者第一次署名。他们的作品有 {{ fmtPct(site.firstWorks.debutRate) }} 在 30 天内被删；其他作者是 {{ fmtPct(site.firstWorks.otherRate) }}。</p>
            <div class="a26-versus">
              <div><Annual2026Num class="huge" format="pct" :value="site.firstWorks.debutRate" :active="isOn('first-works')" /><span class="k">新作者 · {{ fmtInt(site.firstWorks.debutN) }} 篇</span></div>
              <div><Annual2026Num class="huge muted" format="pct" :value="site.firstWorks.otherRate" :active="isOn('first-works')" /><span class="k">其他作者 · {{ fmtInt(site.firstWorks.otherN) }} 篇</span></div>
            </div>
            <p class="a26-note">被删之后，有 {{ site.firstWorks.reposted }} 篇改好后以同名重新发布。如果你今年的第一篇没有留下，你并不孤单；草稿与批判区的大多数新帖，两小时内就会有人回应。</p>
          </div>
        </section>

        <section id="words" data-slide data-label="年度新词" data-chapter="site" class="a26-slide" :class="on('words')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('words') }} · 全站</span><span>2026 年原创正文中显著变多的词</span></div>
            <h2 class="a26-h2"><span class="a26-r">今年的正文里，多了这些词</span></h2>
            <ul class="a26-words">
              <li v-for="(w, i) in site.words" :key="w.word" :style="{ '--s': wordSize(w.authors), '--d': `${i * 70}ms` }">
                <span class="w">{{ w.word }}</span>
                <span class="m">{{ w.label }} · {{ w.authors }} 位作者 · 往年的 {{ w.ratio }} 倍</span>
              </li>
            </ul>
            <p class="a26-note">另外，内容警告组件在今年普及："{{ site.cwWords.map(w => w.word).join('、') }}"等用语出现在约 {{ cwAuthors }} 位作者的作品里。筛选标准：至少 12 篇、5 位不同作者使用，且显著高于 2021–2025 年。</p>
          </div>
        </section>

        <section id="classics" data-slide data-label="回望经典" data-chapter="site" class="a26-slide" :class="on('classics')">
          <div class="a26-in a26-two">
            <div>
              <div class="a26-meta"><span>{{ code('classics') }} · 全站</span><span>被 2026 年新作链接的次数</span></div>
              <h2 class="a26-h2"><span class="a26-r">新作最常回望的经典</span></h2>
              <p class="a26-sub">{{ fmtInt(site.citations.works) }} 篇仍在站的新作里，{{ fmtInt(site.citations.citing) }} 篇链接了其他作者的作品。作者之外，还有 {{ fmtInt(site.maintenance.maintainers) }} 人修改过 {{ fmtInt(site.maintenance.works) }} 篇不属于自己的作品。</p>
              <p v-if="site.citations.new.length" class="a26-list-h">被链接最多的 2026 新作</p>
              <ol class="a26-list compact">
                <li v-for="w in site.citations.new" :key="w.title">
                  <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink><span v-else>{{ w.title }}</span>
                  <span class="meta" /><span class="num">{{ w.n }}</span>
                </li>
              </ol>
            </div>
            <ol class="a26-list big">
              <li v-for="w in site.citations.classics" :key="w.title">
                <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`">{{ w.title }}</NuxtLink><span v-else>{{ w.title }}</span>
                <span class="meta">{{ w.year }}</span><span class="num">{{ w.n }}</span>
              </li>
            </ol>
          </div>
        </section>

        <section id="end" data-slide data-label="附录" data-chapter="site" class="a26-slide a26-end" :class="on('end')">
          <div class="a26-in">
            <div class="a26-meta"><span>{{ code('end') }} · 附录</span><span>口径与说明</span></div>
            <h2 class="a26-h2"><span class="a26-r">关于这份档案</span></h2>
            <ul class="a26-method">
              <li>这是演示版：数据截至 {{ site.asOf }}，正式版会在 12 月 25 日冻结后重新生成。</li>
              <li>投票按"页面 × 投票者 × 日期"去重；投票只精确到天，所以这里没有"几点投票"。</li>
              <li>2025 年 9 月以前，发布后很快被删的页面没有被收录，因此不比较两年的新发表数与删除数。</li>
              <li>比例旁的区间是 95% 置信区间；"更少被删""回来了"这类对比都是相关，不是因果。</li>
              <li>"第一次出现"指第一次留下可观察的记录，不等于注册时间。</li>
            </ul>
            <div class="a26-end-actions">
              <button type="button" class="a26-btn" @click="go(0)">回到开头</button>
              <button v-if="me" type="button" class="a26-btn ghost" @click="copyLink">{{ copied ? '已复制链接' : '复制我的档案链接' }}</button>
              <NuxtLink to="/annual2025" class="a26-btn ghost">2025 年度总结</NuxtLink>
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
import { dayLabel, FIRST_TYPE_LABEL, fmtGrowth, fmtInt, fmtPct } from '~/composables/useAnnual2026'
import { useAuth } from '~/composables/useAuth'

definePageMeta({ layout: 'blank' })
useHead({
  title: '2026 年度档案（演示版）',
  meta: [{ name: 'description', content: 'SCP 中文站 2026 年度档案演示版：翻译浪潮、新来的人、常青档案，以及你自己的 2026。' }]
})

const { $bff } = useNuxtApp()
const { user: authUser } = useAuth()

const { data: siteData } = await useAsyncData('annual2026-site', () => ($bff as any)('/annual-summary/2026/site.json') as Promise<A26Site>)
const site = computed(() => siteData.value || null)

// ---------- 个人数据 ----------
const me = ref<A26User | null>(null)
const userLoading = ref(false)
const userError = ref<string | null>(null)
const myWid = computed(() => {
  const w = (authUser.value as any)?.linkedWikidotId
  return typeof w === 'number' ? w : null
})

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
    if (jump) go(1)
  } catch (e: any) {
    const status = e?.response?.status ?? e?.statusCode
    userError.value = status === 404 ? '这位用户在 2026 年没有可统计的记录。' : '加载失败，请稍后再试。'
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
const eraAria = computed(() => (me.value?.votes?.eras || []).map(e => `${e[0]} ${e[1]} 篇`).join('，'))
const catMax = computed(() => Math.max(1, ...(me.value?.votes?.cats || []).map(c => c[1])))
const newcomerHead = computed(() => {
  const n = me.value?.newcomer
  if (!n) return ''
  if (n.daysToWork != null) return `从第一次出现到第一篇作品，你用了 ${n.daysToWork} 天`
  if (n.daysToPost != null) return '这是你在这里的第一年'
  return '这是你在这里的第一年'
})

// ---------- 全站派生 ----------
const totals = computed(() => {
  const t = site.value!.totals
  return [
    { k: '投票', v: t.votes }, { k: '投票者', v: t.voters }, { k: '页面修订', v: t.revisions },
    { k: '论坛发言', v: t.posts }, { k: '仍在站的原创', v: t.liveOriginals }, { k: '仍在站的译作', v: t.liveTranslations }
  ]
})
const peakIdx = computed(() => {
  const v = site.value!.calendar.votes
  return v.indexOf(Math.max(...v))
})
const transMax = computed(() => Math.max(1, ...site.value!.translation.branches.map(b => Math.max(b.y2025, b.y2026))))
const strata = computed(() => [...site.value!.cohorts].reverse())
const strataAria = computed(() => strata.value.map(c => `${c.label} ${fmtPct(c.share)}`).join('，'))
const archYears = computed(() => site.value!.archive.byYear.filter(y => y.year < 2026))
const archMax = computed(() => Math.max(1, ...archYears.value.map(y => y.votes)))
const funnel = computed(() => [
  { k: '第一次留下记录', v: site.value!.newcomers.n },
  { k: '在论坛发过言', v: site.value!.newcomers.posted },
  { k: `写出了署名作品（中位用时 ${site.value!.newcomers.daysToWork} 天）`, v: site.value!.newcomers.wrote }
])
const forumRows = computed(() => [...site.value!.forum.response].sort((a, b) => b.rate - a.rate).slice(0, 7))
const siteForumPeak = computed(() => { const h = site.value!.forum.hours; return h.indexOf(Math.max(...h)) })
const wordMax = computed(() => Math.max(1, ...site.value!.words.map(w => w.authors)))
const wordSize = (a: number) => (0.55 + 0.45 * (a / wordMax.value)).toFixed(3)
const cwAuthors = computed(() => Math.max(0, ...site.value!.cwWords.map(w => w.authors)))

// ---------- 翻页 ----------
const deckRef = ref<HTMLElement | null>(null)
const slides = ref<{ id: string; label: string; chapter: string }[]>([])
const active = ref(0)
const seen = ref<Record<string, boolean>>({})
const jsReady = ref(false)
const copied = ref(false)
let io: IntersectionObserver | null = null

const pad = (n: number) => String(n).padStart(2, '0')
const on = (id: string) => ({ on: !!seen.value[id] })
const isOn = (id: string) => !!seen.value[id]
const code = (id: string) => {
  const i = slides.value.findIndex(s => s.id === id)
  return `档案 ${pad(i < 0 ? 0 : i + 1)} / ${pad(slides.value.length)}`
}

function collect() {
  const deck = deckRef.value
  if (!deck) return
  const els = Array.from(deck.querySelectorAll<HTMLElement>('[data-slide]'))
  slides.value = els.map(el => ({ id: el.id, label: el.dataset.label || '', chapter: el.dataset.chapter || 'site' }))
  io?.disconnect()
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
  try { await navigator.clipboard.writeText(url); copied.value = true; setTimeout(() => { copied.value = false }, 2000) } catch { window.prompt?.('复制这个链接', url) }
}

onMounted(async () => {
  // 封面用纯 CSS 入场动画（首帧即开始），这里先标记为已见，避免水合后再被盖住一次。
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
/* Layout: 一组满屏"档案页"，原生 scroll-snap 翻页；每页顶部一行等宽档案编号，标题以涂黑条解密的方式出场。 */
.a26 {
  --a26-paper: #eceef0; --a26-sheet: #f7f8f9; --a26-ink: #121518; --a26-ink2: #454c55; --a26-mute: #757c86; --a26-rule: #d1d5da;
  --a26-redact: #121518; --a26-stamp: #c3362b; --a26-data: #2a78d6; --a26-dim: #b6bcc4;
  --a26-h0: #dde1e6; --a26-h1: #cde2fb; --a26-h2: #86b6ef; --a26-h3: #3987e5; --a26-h4: #1c5cab; --a26-h5: #0d366b;
  --a26-serif: "Noto Serif SC", "Source Han Serif SC", "Source Han Serif CN", "Songti SC", "STSong", "SimSun", serif;
  --a26-sans: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", system-ui, sans-serif;
  --a26-mono: "IBM Plex Mono", "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --a26-top: 52px;
  position: fixed; inset: 0; background: var(--a26-paper); color: var(--a26-ink); font-family: var(--a26-sans);
  -webkit-font-smoothing: antialiased; color-scheme: light;
}
html.dark .a26 {
  --a26-paper: #111418; --a26-sheet: #191d22; --a26-ink: #ebe9e3; --a26-ink2: #b9bfc8; --a26-mute: #868d97; --a26-rule: #2b3138;
  --a26-redact: #ebe9e3; --a26-stamp: #e2574c; --a26-data: #3987e5; --a26-dim: #4b525c;
  --a26-h0: #20252b; --a26-h1: #173d6b; --a26-h2: #1c5cab; --a26-h3: #3987e5; --a26-h4: #6da7ec; --a26-h5: #b7d3f6;
  color-scheme: dark;
}
.a26 a { color: inherit; text-decoration: underline; text-decoration-color: var(--a26-rule); text-underline-offset: 3px; }
.a26 a:hover { text-decoration-color: var(--a26-stamp); }
.a26 :focus-visible { outline: 2px solid var(--a26-data); outline-offset: 2px; }

/* 顶栏与进度 */
.a26-top { position: absolute; z-index: 10; top: 0; left: 0; right: 0; height: calc(var(--a26-top) + env(safe-area-inset-top, 0px)); padding: env(safe-area-inset-top, 0px) max(20px, env(safe-area-inset-right, 0px)) 0 max(20px, env(safe-area-inset-left, 0px));
  display: flex; align-items: center; gap: 16px; font-family: var(--a26-mono); font-size: 12px; letter-spacing: .06em; background: linear-gradient(var(--a26-paper) 60%, transparent); pointer-events: none; }
.a26-top > * { pointer-events: auto; }
.a26-brand { font-weight: 600; text-decoration: none !important; }
.a26-top-meta { color: var(--a26-mute); }
.a26-top-count { margin-left: auto; font-variant-numeric: tabular-nums; }
.a26-top-count i { font-style: normal; color: var(--a26-mute); margin: 0 4px; }
.a26-progress { position: absolute; z-index: 11; top: 0; left: 0; right: 0; height: 2px; }
.a26-progress i { display: block; height: 100%; background: var(--a26-stamp); transform-origin: left; transition: transform .4s ease; }

/* 章节导轨 */
.a26-rail { position: absolute; z-index: 10; right: max(14px, env(safe-area-inset-right, 0px)); top: 50%; transform: translateY(-50%); display: grid; gap: 2px; }
.a26-rail button { display: flex; align-items: center; justify-content: flex-end; gap: 10px; background: none; border: 0; padding: 3px 0; cursor: pointer; color: var(--a26-mute); font-size: 12px; }
.a26-rail button i { width: 6px; height: 6px; border-radius: 50%; background: var(--a26-dim); transition: transform .2s, background .2s; }
.a26-rail button.me i { background: var(--a26-h2); }
.a26-rail button.cur i { background: var(--a26-stamp); transform: scale(1.6); }
.a26-rail .lab { opacity: 0; transform: translateX(4px); transition: opacity .2s, transform .2s; white-space: nowrap; }
.a26-rail button.cur .lab, .a26-rail button:hover .lab, .a26-rail button:focus-visible .lab { opacity: 1; transform: none; color: var(--a26-ink); }
@media (max-width: 1023px) { .a26-rail { display: none; } }

/* 牌组 */
.a26-deck { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; scroll-snap-type: y mandatory; scroll-behavior: auto; }
@media (pointer: coarse), (max-height: 640px) { .a26-deck { scroll-snap-type: y proximity; } }
.a26-slide { min-height: 100dvh; scroll-snap-align: start; display: grid; align-content: center; padding-top: calc(var(--a26-top) + env(safe-area-inset-top, 0px) + 12px); padding-bottom: calc(40px + env(safe-area-inset-bottom, 0px));
  padding-left: max(20px, env(safe-area-inset-left, 0px)); padding-right: max(20px, env(safe-area-inset-right, 0px)); border-bottom: 1px solid var(--a26-rule); }
@media (min-width: 1024px) { .a26-slide { padding-right: 150px; padding-left: 56px; } }
.a26-in { width: 100%; max-width: 1120px; margin: 0 auto; display: grid; gap: 22px; min-width: 0; }
.a26-two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 48px; align-items: center; }
.a26-two > div { display: grid; gap: 22px; min-width: 0; }
@media (max-width: 860px) { .a26-two { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
.a26-center { justify-items: center; }
.a26-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; font-family: var(--a26-mono); font-size: 12px; letter-spacing: .06em; color: var(--a26-mute); border-top: 2px solid var(--a26-ink); padding-top: 8px; }
.a26-h2 { font-family: var(--a26-serif); font-weight: 700; font-size: clamp(26px, 3.4vw, 44px); line-height: 1.3; margin: 0; text-wrap: balance; max-width: 20em; letter-spacing: .01em; }
.a26-sub { margin: 0; font-size: clamp(15px, 1.35vw, 18px); line-height: 1.8; color: var(--a26-ink2); max-width: 40em; }
.a26-sub b, .a26-lede b { color: var(--a26-ink); font-weight: 700; }
.a26-lede { margin: 0; font-size: clamp(16px, 1.5vw, 19px); line-height: 1.85; color: var(--a26-ink2); max-width: 36em; }
.a26-note { margin: 0; font-size: 13px; line-height: 1.75; color: var(--a26-mute); max-width: 52em; }
.a26-hint { font-family: var(--a26-mono); font-size: 12px; color: var(--a26-mute); }

/* 涂黑条解密（唯一的编排动效） */
.a26-r { background: linear-gradient(var(--a26-redact), var(--a26-redact)) no-repeat right center / 0% 100%; -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: 0 .06em;
  transition: background-size .8s cubic-bezier(.7, 0, .2, 1) .1s, color .25s ease .55s; }
.a26-js .a26-slide:not(.on) .a26-r { background-size: 100% 100%; color: transparent; }
.a26-stamp { display: inline-block; justify-self: start; font-family: var(--a26-serif); font-weight: 700; color: var(--a26-stamp); border: 3px solid var(--a26-stamp); border-radius: 4px; padding: 2px 12px; letter-spacing: .12em;
  transform: rotate(-6deg); opacity: .9; transition: transform .35s cubic-bezier(.3, 1.6, .5, 1) .9s, opacity .2s ease .9s; }
.a26-stamp.big { font-size: clamp(34px, 5vw, 60px); font-family: var(--a26-sans); font-weight: 800; letter-spacing: .02em; padding: 0 18px; }
.a26-js .a26-slide:not(.on) .a26-stamp { opacity: 0; transform: rotate(-6deg) scale(1.5); }
.a26-grow { transform-origin: left center; transition: transform .8s cubic-bezier(.2, .7, .2, 1) .25s; }
.a26-js .a26-slide:not(.on) .a26-grow { transform: scaleX(0); }
.a26-rise { transform-origin: bottom center; transition: transform .8s cubic-bezier(.2, .7, .2, 1) .25s; }
.a26-js .a26-slide:not(.on) .a26-rise { transform: scaleY(0); }
/* 子组件的入场前状态（放在全局样式里；Vue scoped 的 :global() 会吞掉后续选择器） */
.a26-js .a26-cal:not(.on) .a26-cal-month { opacity: .12; }
.a26-js .a26-clock:not(.on) .bar { transform: scale(.5); }
.a26-js .a26-tl:not(.on) .a26-tl-bar { transform: scaleX(0); }
@media (prefers-reduced-motion: reduce) {
  .a26-js .a26-cal:not(.on) .a26-cal-month { opacity: 1; }
  .a26-js .a26-clock:not(.on) .bar, .a26-js .a26-tl:not(.on) .a26-tl-bar { transform: none; }
  .a26-r, .a26-stamp, .a26-grow, .a26-rise, .a26-progress i { transition: none !important; }
  .a26-js .a26-slide:not(.on) .a26-r { background-size: 0% 100%; color: inherit; }
  .a26-js .a26-slide:not(.on) .a26-stamp { opacity: .9; transform: rotate(-6deg); }
  .a26-js .a26-slide:not(.on) .a26-grow, .a26-js .a26-slide:not(.on) .a26-rise { transform: none; }
}

/* 封面：纯 CSS 解密入场，不依赖水合 */
.a26-cover .a26-r { animation: a26-declass .9s cubic-bezier(.7, 0, .2, 1) .25s both; }
.a26-cover .a26-cover-h .a26-r { animation-delay: .5s; }
.a26-cover .a26-cover-stamp { animation: a26-thud .4s cubic-bezier(.3, 1.6, .5, 1) 1.25s both; }
@keyframes a26-declass { from { background-size: 100% 100%; color: transparent; } 60% { color: transparent; } to { background-size: 0% 100%; } }
@keyframes a26-thud { from { opacity: 0; transform: rotate(-6deg) scale(1.6); } to { opacity: .9; transform: rotate(-6deg) scale(1); } }
@media (prefers-reduced-motion: reduce) { .a26-cover .a26-r, .a26-cover .a26-cover-stamp { animation: none; } }
.a26-cover .a26-in { gap: 26px; }
.a26-cover-grid { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 56px; align-items: center; }
.a26-cover-main { display: grid; gap: 26px; min-width: 0; }
.a26-cover-art { margin: 0; display: grid; gap: 10px; opacity: .92; }
.a26-cover-art figcaption { font-family: var(--a26-mono); font-size: 11px; color: var(--a26-mute); letter-spacing: .04em; }
@media (max-width: 960px) { .a26-cover-grid { grid-template-columns: minmax(0, 1fr); } .a26-cover-art { display: none; } }
.a26-cover-title { position: relative; display: grid; gap: 4px; }
.a26-cover-year { font-family: var(--a26-sans); font-weight: 800; font-size: clamp(88px, 17vw, 220px); line-height: .9; letter-spacing: -.035em; }
.a26-cover-h { margin: 0; font-family: var(--a26-serif); font-weight: 700; font-size: clamp(34px, 6vw, 76px); line-height: 1.15; }
.a26-cover-stamp { position: absolute; right: 0; top: -4%; font-size: clamp(18px, 2.4vw, 30px); }
.a26-cover-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; }

/* 按钮 */
.a26-btn { display: inline-flex; align-items: center; justify-content: center; height: 44px; padding: 0 18px; border-radius: 4px; border: 1px solid var(--a26-ink); background: var(--a26-ink); color: var(--a26-paper) !important;
  font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; text-decoration: none !important; white-space: nowrap; }
.a26-btn.ghost { background: transparent; color: var(--a26-ink) !important; }
.a26-btn:disabled { opacity: .5; cursor: default; }
.a26-btn:not(:disabled):hover { border-color: var(--a26-stamp); }

/* 数字块 */
.a26-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0; border-top: 1px solid var(--a26-rule); }
.a26-stats.six { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 700px) { .a26-stats.six { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.a26-stat { display: grid; gap: 4px; align-content: start; padding: 18px 18px 18px 0; border-bottom: 1px solid var(--a26-rule); min-width: 0; }
.a26-stat .k { font-size: 13px; color: var(--a26-ink2); }
.a26-stat .v { font-weight: 800; font-size: clamp(32px, 4.6vw, 60px); line-height: 1.05; letter-spacing: -.02em; }
.a26-stat .d { font-size: 12.5px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }

/* 横向条 */
.a26-hbars { display: grid; gap: 10px; }
.a26-hbars .row { display: grid; grid-template-columns: 6.5em minmax(0, 1fr) 3.5em; align-items: center; gap: 12px; font-size: 14px; }
.a26-hbars .lab { color: var(--a26-ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.a26-hbars .track { height: 10px; background: var(--a26-h0); border-radius: 0 5px 5px 0; overflow: hidden; }
.a26-hbars .track i { display: block; height: 100%; background: var(--a26-data); border-radius: 0 5px 5px 0; }
.a26-hbars .val { text-align: right; font-variant-numeric: tabular-nums; color: var(--a26-ink); }

/* 成对条（翻译） */
.a26-pairs { display: grid; gap: 12px; }
.a26-pairs .row { display: grid; grid-template-columns: 4.5em minmax(0, 1fr); gap: 12px; align-items: center; }
.a26-pairs .lab { font-size: 14px; color: var(--a26-ink2); }
.a26-pairs .bars { display: grid; gap: 3px; }
.a26-pairs .track { display: flex; align-items: center; gap: 8px; height: 11px; }
.a26-pairs .track i { display: block; height: 100%; min-width: 2px; border-radius: 0 5px 5px 0; }
.a26-pairs .track em { font-style: normal; font-size: 12px; color: var(--a26-ink2); font-variant-numeric: tabular-nums; }
i.dim { background: var(--a26-dim); } i.data { background: var(--a26-data); }
.a26-legend { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--a26-ink2); }
.a26-legend span { display: inline-flex; align-items: center; gap: 6px; }
.a26-legend i { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }

/* 大数 + 说明 */
.a26-big-line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 28px; }
.a26-big-line .huge { font-weight: 800; font-size: clamp(72px, 11vw, 150px); line-height: .85; letter-spacing: -.04em; }
/* 对比大数 */
.a26-versus { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 32px; }
.a26-versus > div { display: grid; gap: 8px; align-content: start; }
.a26-versus .huge { font-weight: 800; font-size: clamp(72px, 13vw, 180px); line-height: .9; letter-spacing: -.04em; }
.a26-versus .huge.muted { color: var(--a26-mute); }
.a26-versus .k { font-size: 14px; color: var(--a26-ink2); }
.a26-vbar { display: block; height: 10px; background: var(--a26-h0); border-radius: 0 5px 5px 0; overflow: hidden; }
.a26-vbar i { display: block; height: 100%; border-radius: 0 5px 5px 0; }

/* 地层 */
.a26-strata { display: flex; flex-direction: column; height: min(56vh, 440px); gap: 2px; }
.a26-strata .layer { display: flex; justify-content: space-between; align-items: center; padding: 0 16px; min-height: 26px; color: var(--a26-ink); font-size: 14px; transform-origin: left; transition: transform .7s cubic-bezier(.2, .7, .2, 1) var(--d); }
.a26-strata .layer.dark { color: #fff; }
html.dark .a26-strata .layer.dark { color: #0b0b0b; }
.a26-strata .val { font-weight: 800; font-size: clamp(16px, 1.8vw, 22px); font-variant-numeric: tabular-nums; }
.a26-js .a26-slide:not(.on) .a26-strata .layer { transform: scaleX(.04); }

/* 年份柱 */
.a26-cols { display: flex; align-items: flex-end; gap: 4px; height: 160px; }
.a26-cols .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 100%; gap: 4px; min-width: 0; }
.a26-cols .col i { display: block; width: 100%; max-width: 24px; background: var(--a26-data); border-radius: 4px 4px 0 0; }
.a26-cols .col em { font-style: normal; font-family: var(--a26-mono); font-size: 10.5px; color: var(--a26-mute); }

/* 列表 */
.a26-list-h { margin: 0; font-size: 13px; color: var(--a26-mute); }
.a26-list { list-style: none; margin: 0; padding: 0; display: grid; counter-reset: a26; }
.a26-list li { counter-increment: a26; display: grid; grid-template-columns: 2em minmax(0, 1fr) auto 3.5em; gap: 10px; align-items: baseline; padding: 11px 0; border-bottom: 1px solid var(--a26-rule); font-size: 15px; }
.a26-list li::before { content: counter(a26, decimal-leading-zero); font-family: var(--a26-mono); font-size: 12px; color: var(--a26-mute); }
.a26-list li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.a26-list .meta { font-family: var(--a26-mono); font-size: 12px; color: var(--a26-mute); }
.a26-list .num { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.a26-list.big li { font-size: clamp(16px, 1.6vw, 20px); padding: 14px 0; }
.a26-list.compact li { font-size: 14px; padding: 8px 0; }

/* 新人漏斗 */
.a26-funnel { display: grid; gap: 14px; }
.a26-funnel .step { display: grid; grid-template-columns: minmax(0, 1fr) 5.5em; grid-template-areas: "bar v" "k k"; gap: 4px 16px; align-items: center; }
.a26-funnel .bar { grid-area: bar; height: 22px; }
.a26-funnel .bar i { display: block; height: 100%; width: var(--w); min-width: 3px; background: var(--a26-data); border-radius: 0 4px 4px 0; transition-delay: var(--d); }
.a26-funnel .v { grid-area: v; font-weight: 800; font-size: 26px; text-align: right; }
.a26-funnel .k { grid-area: k; font-size: 13px; color: var(--a26-ink2); }

/* 分段条（个人年代） */
.a26-seg { display: flex; gap: 2px; height: 52px; }
.a26-seg-part { display: flex; align-items: center; padding: 0 10px; min-width: 0; border-radius: 3px; color: #fff; font-size: 14px; }
.a26-seg-part:nth-child(n+4) { color: #0b0b0b; }
html.dark .a26-seg-part { color: #0b0b0b; }
html.dark .a26-seg-part:nth-child(n+4) { color: #fff; }
.a26-seg-part.empty { display: none; }

/* 年度新词 */
.a26-words { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 18px 40px; align-items: baseline; }
.a26-words li { display: grid; gap: 2px; transition: opacity .5s ease var(--d), transform .5s ease var(--d); }
.a26-words .w { font-family: var(--a26-serif); font-weight: 700; font-size: calc(var(--s) * clamp(48px, 7vw, 96px)); line-height: 1.1; }
.a26-words .m { font-size: 12.5px; color: var(--a26-mute); }
.a26-js .a26-slide:not(.on) .a26-words li { opacity: 0; transform: translateY(10px); }
@media (prefers-reduced-motion: reduce) { .a26-words li { transition: none; } .a26-js .a26-slide:not(.on) .a26-words li { opacity: 1; transform: none; } }

/* 旅程 */
.a26-journey { list-style: none; margin: 0; padding: 0 0 0 18px; display: grid; gap: 18px; border-left: 2px solid var(--a26-ink); }
.a26-journey li { display: grid; gap: 2px; position: relative; }
.a26-journey li::before { content: ""; position: absolute; left: -25px; top: 8px; width: 10px; height: 10px; border-radius: 50%; background: var(--a26-stamp); box-shadow: 0 0 0 3px var(--a26-paper); }
.a26-journey b { font-size: 22px; }
.a26-journey span { color: var(--a26-ink2); }

/* 附录 */
.a26-method { margin: 0; padding-left: 1.2em; display: grid; gap: 8px; color: var(--a26-ink2); font-size: 15px; line-height: 1.75; max-width: 46em; }
.a26-end-actions { display: flex; flex-wrap: wrap; gap: 10px; }

@media (max-width: 600px) {
  .a26-top-meta { display: none; }
  .a26-versus { gap: 18px; }
  .a26-cover-stamp { right: 0; top: 4%; }
  .a26-slide { padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px)); }
}
</style>
