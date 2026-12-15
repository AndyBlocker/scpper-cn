<template>
  <div class="a26" :class="{ 'a26-js': jsReady }" :style="{ '--cur': curHue }">
    <header class="a26-top">
      <NuxtLink to="/" class="a26-brand">SCPPER-CN</NuxtLink>
      <span class="a26-top-meta">2026 年度总结</span>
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
            :class="{ cur: i === active }"
            :style="{ '--i': i, '--h': s.hue }"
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
        <div class="a26-wrap"><h1 class="a26-title">数据暂时加载不了，请稍后刷新。</h1></div>
      </section>

      <template v-else>
        <!-- 封面 -->
        <section id="cover" data-slide data-label="封面" data-hue="#f3f1ec" class="a26-slide a26-cover" :class="on('cover')" style="--hue: #f3f1ec">
          <div class="a26-wrap a26-cover-grid">
            <div class="a26-cover-main">
              <p class="a26-kicker">SCP 中文站 · 年度数据</p>
              <h1 class="a26-cover-year" aria-label="2026">
                <span v-for="(ch, i) in '2026'" :key="i" class="digit" :style="{ '--i': i }" aria-hidden="true">{{ ch }}</span>
              </h1>
              <ul class="a26-cover-stats">
                <li><b>{{ fmtInt(liveTotal) }}</b><span>篇新作品</span></li>
                <li><b>{{ fmtInt(site.totals.votes[1]) }}</b><span>张票</span></li>
                <li><b>{{ fmtInt(site.totals.newUsers[1]) }}</b><span>位新用户</span></li>
              </ul>
              <ClientOnly>
                <Annual2026UserPicker :busy="userLoading" :message="userError" :my-wid="myWid" @pick="pickUser" />
              </ClientOnly>
              <div class="a26-cover-foot">
                <button type="button" class="a26-btn" @click="goId(me ? 'me' : 'overview')">{{ me ? '个人数据' : '开始' }} <span aria-hidden="true">↓</span></button>
                <button v-if="me" type="button" class="a26-btn ghost" @click="goId('overview')">全站数据</button>
              </div>
            </div>
            <figure class="a26-cover-art">
              <div class="a26-cover-mosaic">
                <ClientOnly>
                  <Annual2026Mosaic :codes="site.mosaic" :colors="catColorList" :label="`2026 年发布、目前在站的 ${liveTotal} 篇作品：每月一列，轴线上方原创、下方翻译`" />
                </ClientOnly>
              </div>
              <figcaption>
                <span v-for="c in site.composition" :key="c.cat" class="chip"><i :style="{ background: CAT_COLORS[c.cat] }" />{{ c.label }}</span>
                <span class="hint">■ 1 格 = 1 篇</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <!-- 个人 -->
        <template v-if="me">
          <section id="me" data-slide data-label="个人概览" data-hue="#ff9f6b" class="a26-slide" :class="on('me')" style="--hue: #ff9f6b">
            <div class="a26-wrap a26-split">
              <div class="a26-anchor">
                <p class="a26-kicker">个人</p>
                <h2 class="a26-title big" :class="{ long: me.name.length > 10, xlong: me.name.length > 16 }">{{ me.name }}</h2>
                <p class="a26-sub"><template v-if="me.since === 2026">2026 年新来 · </template><template v-else-if="me.since">{{ me.since }} 年起 · </template>活跃 {{ fmtInt(me.activeDays || 0) }} 天</p>
              </div>
              <div class="a26-flow">
                <dl class="a26-card a26-sheet" style="--d: 1; --i: 0">
                  <div v-if="me.votes"><dt>投票</dt><dd><b>{{ fmtInt(me.votes.n) }}</b> 票（+{{ fmtInt(me.votes.up) }} / −{{ fmtInt(me.votes.down) }}），{{ me.votes.days }} 天</dd></div>
                  <div v-if="me.forum"><dt>讨论区</dt><dd><b>{{ fmtInt(me.forum.posts) }}</b> 帖，新开 {{ me.forum.threads }} 个<template v-if="me.forum.replies">，被回复 {{ me.forum.replies }} 次</template><template v-if="me.forum.firstResp >= 3">，{{ me.forum.firstResp }} 次抢到第一个回帖</template>；常在 {{ me.forum.peakHour }} 点</dd></div>
                  <div v-if="me.edits"><dt>编辑</dt><dd><b>{{ fmtInt(me.edits.n) }}</b> 次，{{ me.edits.pages }} 个页面<template v-if="me.edits.maint">，改过别人作品 {{ me.edits.maint }} 篇</template></dd></div>
                  <div v-if="me.author"><dt>作品</dt><dd><b>{{ me.author.works }}</b> 篇（原创 {{ me.author.originals }}，翻译 {{ me.author.translations }}），在站 {{ me.author.live }} 篇</dd></div>
                  <div v-if="me.newcomer"><dt>入站</dt><dd>{{ isoLabel(me.newcomer.first) }}第一次{{ FIRST_TYPE_SHORT[me.newcomer.type || ''] || '活动' }}<template v-if="me.newcomer.daysToPost != null">，{{ dayAfter(me.newcomer.daysToPost) }}发第一帖</template><template v-if="me.newcomer.daysToWork != null">，{{ dayAfter(me.newcomer.daysToWork) }}发第一篇作品</template></dd></div>
                </dl>
              </div>
            </div>
          </section>

          <section v-if="meCal" id="me-calendar" data-slide data-label="个人日历" data-hue="#ff9f6b" class="a26-slide" :class="on('me-calendar')" style="--hue: #ff9f6b">
            <div class="a26-wrap a26-stack">
              <div class="a26-anchor">
                <h2 class="a26-title">每日活动</h2>
                <p class="a26-sub">最长连续 {{ me.streak }} 天</p>
              </div>
              <div class="a26-flow">
                <div class="a26-card" style="--d: 1; --i: 0">
                  <Annual2026Calendar :start="site.calendar.start" :values="meCal" unit="次" :default-day="me.peak ? me.peak.day : null" :active="isOn('me-calendar')" />
                </div>
              </div>
            </div>
          </section>

          <section v-if="me.votes" id="me-votes" data-slide data-label="个人投票" data-hue="#ff9f6b" class="a26-slide" :class="on('me-votes')" style="--hue: #ff9f6b">
            <div class="a26-wrap a26-split">
              <div class="a26-anchor">
                <h2 class="a26-title">投票</h2>
                <template v-if="eraLead">
                  <p class="a26-hero">{{ fmtPct(eraLead.share, 0) }}</p>
                  <p class="a26-sub">投给了{{ eraLead.label }}（全站中位数 {{ fmtPct(eraLead.site, 0) }}）</p>
                </template>
                <p v-else class="a26-sub">{{ fmtInt(me.votes.n) }} 票</p>
                <p v-if="me.votes.oldest" class="a26-sub small">投过的最早的作品：<NuxtLink :to="`/page/${me.votes.oldest.wid}`">{{ me.votes.oldest.title }}</NuxtLink>（{{ me.votes.oldest.year }}）</p>
              </div>
              <div class="a26-flow">
                <div v-if="eraLead" class="a26-card" style="--d: .8; --i: 0">
                  <p class="a26-card-h">按页面发布年份</p>
                  <div class="a26-seg" role="img" :aria-label="eraAria">
                    <span v-for="(e, i) in me.votes.eras" :key="e[0]" class="a26-seg-part" :class="[`s${i}`, { empty: !e[1] }]" :style="{ flexGrow: e[1], '--i': i }">
                      <b v-if="eraShare(e[1]) >= 0.1">{{ fmtPct(eraShare(e[1]), 0) }}</b>
                    </span>
                  </div>
                  <div class="a26-legend"><span v-for="(e, i) in me.votes.eras" :key="e[0]"><i :class="`s${i}`" />{{ e[0] }} · {{ e[1] }}</span></div>
                </div>
                <div v-if="me.votes.cats" class="a26-card" style="--d: 1.25; --i: 1">
                  <p class="a26-card-h">+1 按类别</p>
                  <div class="a26-hbars">
                    <div v-for="(c, i) in me.votes.cats" :key="c[0]" class="row" :style="{ '--i': i }">
                      <span class="lab">{{ c[0] }}</span>
                      <span class="track"><i class="a26-grow" :style="{ width: `${(c[1] / catMax) * 100}%`, background: CAT_COLORS[catKey(c[0])] || 'var(--hue)' }" /></span>
                      <span class="val">{{ c[1] }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section v-if="me.author" id="me-works" data-slide data-label="个人作品" data-hue="#ff9f6b" class="a26-slide" :class="on('me-works')" style="--hue: #ff9f6b">
            <div class="a26-wrap a26-split">
              <div class="a26-anchor">
                <h2 class="a26-title">作品</h2>
                <div class="a26-kv">
                  <div><b>{{ me.author.works }}</b><span>篇署名</span></div>
                  <div><b>{{ fmtInt(me.author.supporters) }}</b><span>人投过 +1</span></div>
                  <div v-if="me.author.citedBy"><b>{{ me.author.citedBy }}</b><span>篇别人的新作链到这里</span></div>
                </div>
              </div>
              <div class="a26-flow">
                <div v-if="me.author.top.length" class="a26-card" style="--d: 1.1; --i: 0">
                  <p class="a26-card-h">在站作品</p>
                  <ol class="a26-rank">
                    <li v-for="w in me.author.top" :key="w.wid">
                      <NuxtLink :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink>
                      <span class="m">{{ w.kind === 'original' ? '原创' : '翻译' }}</span>
                      <span class="r">{{ w.rating > 0 ? '+' : '' }}{{ w.rating }}</span>
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          </section>
        </template>

        <!-- 全站数据 -->
        <section id="overview" data-slide data-label="全站数据" data-hue="#8fd3ff" class="a26-slide" :class="on('overview')" style="--hue: #8fd3ff">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <p class="a26-kicker">全站</p>
              <h2 class="a26-title">全站数据</h2>
              </div>
            <ul class="a26-flow a26-numgrid">
              <li v-for="(t, i) in totals" :key="t.k" :style="{ '--d': 0.7 + (i % 4) * 0.22, '--i': i }">
                <span class="k">{{ t.k }}</span>
                <b>{{ fmtInt(t.v[1]) }}</b>
                <span class="chg" :class="{ up: t.v[1] >= t.v[0] }">比去年 {{ fmtGrowth(t.v[0], t.v[1]) }}</span>
              </li>
            </ul>
          </div>
        </section>

        <!-- 作品构成 -->
        <section id="composition" data-slide data-label="作品构成" data-hue="#f3f1ec" class="a26-slide" :class="on('composition')" style="--hue: #f3f1ec">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <h2 class="a26-title">作品构成</h2>
            </div>
            <div class="a26-flow">
              <div class="a26-card a26-plain" style="--d: 1; --i: 0">
                <Annual2026Butterfly :items="compositionItems" :active="!jsReady || isOn('composition')" />
              </div>
            </div>
          </div>
        </section>

        <!-- 类别 -->
        <section
          v-for="cs in catSlides"
          :id="cs.id"
          :key="cs.id"
          data-slide
          :data-label="cs.label"
          :data-hue="CAT_COLORS[cs.main]"
          class="a26-slide a26-catslide"
          :class="on(cs.id)"
          :style="{ '--hue': CAT_COLORS[cs.main] }"
        >
          <div class="a26-band" aria-hidden="true" />
          <div class="a26-catgrid">
            <div class="a26-band-text">
              <p class="a26-kicker">类别</p>
              <h2 class="a26-catname">{{ cs.label }}</h2>
              <dl class="a26-bandstats">
                <div><dt>在站新作</dt><dd>{{ fmtInt(cs.data.n) }}</dd></div>
                <div><dt>原创 / 翻译</dt><dd>{{ fmtInt(cs.data.orig) }} / {{ fmtInt(cs.data.transl) }}</dd></div>
                <div><dt>评分中位数</dt><dd>{{ cs.data.median }}</dd></div>
                <div><dt>占全部新作</dt><dd>{{ fmtPct(cs.data.n / liveTotal, 0) }}</dd></div>
              </dl>
            </div>
            <div class="a26-flow a26-catcards">
              <div class="a26-card" style="--d: .7; --i: 0">
                <p class="a26-card-h">每月发布</p>
                <Annual2026Butterfly :items="monthItems(cs.data)" :show-numbers="false" compact :active="!jsReady || isOn(cs.id)" />
              </div>
              <div class="a26-card wide" style="--d: 1.1; --i: 1">
                <p class="a26-card-h">最高分</p>
                <ol class="a26-rank">
                  <li v-for="w in cs.data.top.slice(0, 5)" :key="w.wid">
                    <NuxtLink :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink>
                    <span class="m">{{ authorLine(w) }}</span>
                    <span class="r">+{{ w.rating }}</span>
                  </li>
                </ol>
              </div>
              <div v-if="cs.data.objectClass" class="a26-card" style="--d: 1.4; --i: 2">
                <p class="a26-card-h">项目等级</p>
                <div class="a26-hbars tight">
                  <div v-for="(o, k) in cs.data.objectClass.filter(x => x[1] > 0)" :key="o[0]" class="row" :style="{ '--i': k }">
                    <span class="lab">{{ o[0] }}</span>
                    <span class="track"><i class="a26-grow" :style="{ width: `${(o[1] / objMax(cs.data)) * 100}%` }" /></span>
                    <span class="val">{{ o[1] }}</span>
                  </div>
                </div>
              </div>
              <div v-else-if="cs.extra" class="a26-card" style="--d: 1.4; --i: 2">
                <p class="a26-card-h row"><span>{{ cs.extra.label }}</span><span class="dot" :style="{ background: CAT_COLORS[cs.extraKey] }" /></p>
                <p class="a26-mini">{{ fmtInt(cs.extra.n) }} 篇 · 原创 {{ cs.extra.orig }} / 翻译 {{ cs.extra.transl }} · 中位数 {{ cs.extra.median }}</p>
                <ol class="a26-rank small">
                  <li v-for="w in cs.extra.top.slice(0, 3)" :key="w.wid">
                    <NuxtLink :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink>
                    <span class="m">{{ authorLine(w) }}</span>
                    <span class="r">+{{ w.rating }}</span>
                  </li>
                </ol>
              </div>
              <div v-if="cs.data.authors.length" class="a26-card" style="--d: 1.7; --i: 3">
                <p class="a26-card-h">原创作者（按新作总分）</p>
                <ol class="a26-people">
                  <li v-for="a in cs.data.authors.slice(0, 4)" :key="a.name">
                    <NuxtLink v-if="a.wid" :to="`/user/${a.wid}`" class="t">{{ a.name }}</NuxtLink><span v-else class="t">{{ a.name }}</span>
                    <span class="m">{{ a.works }} 篇</span>
                    <span class="r">+{{ fmtInt(a.rating) }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <!-- 年度高分 -->
        <section id="top" data-slide data-label="年度高分" data-hue="#f2c14e" class="a26-slide" :class="on('top')" style="--hue: #f2c14e">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <h2 class="a26-title">年度高分</h2>
            </div>
            <div class="a26-flow a26-duo">
              <div v-for="(list, k) in topLists" :key="list.label" class="a26-card" :style="{ '--d': 0.8 + k * 0.45, '--i': k }">
                <p class="a26-card-h">{{ list.label }}</p>
                <ol class="a26-rank podium">
                  <li v-for="w in list.works" :key="w.wid">
                    <span class="dot" :style="{ background: CAT_COLORS[w.cat] }" />
                    <NuxtLink :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink>
                    <span class="m">{{ authorLine(w) }}</span>
                    <span class="r">+{{ w.rating }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <!-- 翻译 -->
        <section id="translation" data-slide data-label="翻译" data-hue="#b48cff" class="a26-slide" :class="on('translation')" style="--hue: #b48cff">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">翻译</h2>
              <p class="a26-hero">{{ fmtGrowth(site.totals.liveTranslations[0], site.totals.liveTranslations[1]) }}</p>
              <p class="a26-sub">在站翻译 {{ fmtInt(site.totals.liveTranslations[0]) }} → {{ fmtInt(site.totals.liveTranslations[1]) }}</p>
              <div class="a26-kv">
                <div><b>{{ jp.y2026 }}</b><span>日文（去年 {{ jp.y2025 }}）</span></div>
                <div><b>{{ site.translation.series10[1] }}</b><span>SCP-9000 段（去年 {{ site.translation.series10[0] }}）</span></div>
                <div><b>{{ site.translation.translators[1] }}</b><span>译者（去年 {{ site.translation.translators[0] }}）</span></div>
              </div>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <p class="a26-card-h">各语种发布数</p>
                <div class="a26-pairs">
                  <div v-for="(b, i) in site.translation.branches" :key="b.key" class="row" :style="{ '--i': i }">
                    <span class="lab">{{ b.label }}</span>
                    <span class="bars">
                      <span class="track"><i class="a26-grow dim" :style="{ width: `${(b.y2025 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2025) }}<small v-if="i === 0"> · 2025</small></em></span>
                      <span class="track"><i class="a26-grow solid" :style="{ width: `${(b.y2026 / transMax) * 100}%` }" /><em>{{ fmtInt(b.y2026) }}<small v-if="i === 0"> · 2026</small></em></span>
                    </span>
                  </div>
                </div>
              </div>
              <div class="a26-card a26-vs" style="--d: 1.35; --i: 1">
                <p class="a26-card-h">发布后 30 天的票数（中位数）</p>
                <div class="pair">
                  <span><b>{{ fmtInt(site.exposure.original.median) }}</b>原创</span>
                  <span><b class="hue">{{ fmtInt(site.exposure.translation.median) }}</b>翻译</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 每日投票 -->
        <section id="rhythm" data-slide data-label="每日投票" data-hue="#4fd1c5" class="a26-slide" :class="on('rhythm')" style="--hue: #4fd1c5">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <h2 class="a26-title">每日投票</h2>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1; --i: 0">
                <Annual2026Calendar :start="site.calendar.start" :values="site.calendar.votes" :notes="site.calendar.notes" unit="票" :default-day="peakIdx" :active="isOn('rhythm')" />
              </div>
            </div>
          </div>
        </section>

        <!-- 投票者 -->
        <section id="cohorts" data-slide data-label="投票者" data-hue="#ff7aa2" class="a26-slide" :class="on('cohorts')" style="--hue: #ff7aa2">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">投票者</h2>
              <p class="a26-hero">{{ fmtPct(site.cohortRecentShare, 0) }}</p>
              <p class="a26-sub">的票来自 2025、2026 年加入的人</p>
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

        <!-- 往年页面 -->
        <section id="archive" data-slide data-label="往年页面" data-hue="#f5b84a" class="a26-slide" :class="on('archive')" style="--hue: #f5b84a">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">往年页面</h2>
              <p class="a26-hero">{{ fmtPct(site.archive.oldShare, 0) }}</p>
              <p class="a26-sub">的票投给了 2026 年以前的页面</p>
              <div class="a26-cols" role="img" :aria-label="archAria">
                <span v-for="(y, i) in archYears" :key="y.year" class="col" :title="`${y.year}：${fmtInt(y.votes)} 票`" :style="{ '--i': i }">
                  <i class="a26-rise" :style="{ height: `${(y.votes / archMax) * 100}%` }" /><em>{{ String(y.year).slice(2) }}</em>
                </span>
              </div>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1.2; --i: 0">
                <p class="a26-card-h">2020 年以前的页面，今年票最多</p>
                <ol class="a26-rank">
                  <li v-for="e in site.archive.evergreen" :key="e.title">
                    <NuxtLink v-if="e.wid" :to="`/page/${e.wid}`" class="t">{{ e.title }}</NuxtLink><span v-else class="t">{{ e.title }}</span>
                    <span class="m">{{ e.year }}</span>
                    <span class="r">{{ fmtInt(e.votes) }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <!-- 新用户 -->
        <section id="newcomers" data-slide data-label="新用户" data-hue="#7ee081" class="a26-slide" :class="on('newcomers')" style="--hue: #7ee081">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">新用户</h2>
              <p class="a26-hero">{{ fmtInt(site.newcomers.n) }}</p>
              <p class="a26-sub">个账号第一次活动</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card a26-funnel" style="--d: 1; --i: 0">
                <div v-for="(f, i) in funnel" :key="f.k" class="frow" :style="{ '--w': `${(f.v / site.newcomers.n) * 100}%`, '--i': i }">
                  <span class="bar"><i class="a26-grow" /></span>
                  <span class="lab">{{ f.k }}</span>
                  <b>{{ fmtInt(f.v) }}</b>
                  <em>{{ fmtPct(f.v / site.newcomers.n, 0) }}</em>
                </div>
                <div class="fsplit">
                  <p class="a26-card-h">第一次活动</p>
                  <div class="segs">
                    <span v-for="(f, i) in firstSteps" :key="f.k" :style="{ flexGrow: f.v, '--i': i }" :class="`s${i}`"><b v-if="f.v / site.newcomers.n >= .12">{{ f.k }} {{ fmtPct(f.v / site.newcomers.n, 0) }}</b></span>
                  </div>
                </div>
                <div class="fret">
                  <p class="a26-card-h">三个月内又回来</p>
                  <div class="rrow"><span>2026</span><span class="track"><i class="a26-grow" :style="{ width: `${site.newcomers.returned * 100}%` }" /></span><b>{{ fmtPct(site.newcomers.returned, 0) }}</b></div>
                  <div class="rrow dim"><span>2025</span><span class="track"><i class="a26-grow" :style="{ width: `${site.newcomers.returned2025 * 100}%` }" /></span><b>{{ fmtPct(site.newcomers.returned2025, 0) }}</b></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 讨论区 -->
        <section id="forum" data-slide data-label="讨论区" data-hue="#6ea8ff" class="a26-slide" :class="on('forum')" style="--hue: #6ea8ff">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">讨论区</h2>
              <p class="a26-hero">{{ fmtPct(site.forum.critique.rate, 0) }}</p>
              <p class="a26-sub">草稿与批判区的新帖一周内有人回复</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <p class="a26-card-h">各版块新帖一周回复率</p>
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
                  <p class="a26-card-h">每小时发帖</p>
                  <p class="a26-clockval"><b>{{ fmtInt(site.forum.hours[forumPeak]) }}</b> 帖 · {{ forumPeak }} 点</p>
                  <p class="a26-clockval dim"><b>{{ fmtInt(site.forum.hours[forumLow]) }}</b> 帖 · {{ forumLow }} 点</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 竞赛 -->
        <section id="contests" data-slide data-label="竞赛" data-hue="#ff8a4c" class="a26-slide" :class="on('contests')" style="--hue: #ff8a4c">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <h2 class="a26-title">竞赛</h2>
              <p class="a26-sub">{{ site.contests.length }} 场竞赛，{{ fmtInt(contestEntries) }} 篇参赛作品</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: 1; --i: 0">
                <Annual2026Timeline :items="site.contests" :active="isOn('contests')" />
              </div>
            </div>
          </div>
        </section>

        <!-- 新词 -->
        <section id="words" data-slide data-label="新词" data-hue="#c3a6ff" class="a26-slide" :class="on('words')" style="--hue: #c3a6ff">
          <div class="a26-wrap a26-stack">
            <div class="a26-anchor">
              <h2 class="a26-title">新词</h2>
              <p class="a26-sub">今年原创里明显多起来的词</p>
            </div>
            <ul class="a26-flow a26-words">
              <li v-for="(w, i) in site.words" :key="w.word" class="a26-card" :style="{ '--d': 0.7 + (i % 3) * 0.35, '--i': i, '--s': wordSize(w.authors) }">
                <span class="w">{{ w.word }}</span>
                <span class="m">{{ w.label }}</span>
                <span class="k"><b>{{ w.ratio }}×</b> · {{ w.authors }} 位作者</span>
              </li>
            </ul>
          </div>
        </section>

        <!-- 被链接最多 -->
        <section id="links" data-slide data-label="被链接最多" data-hue="#5fd3e8" class="a26-slide" :class="on('links')" style="--hue: #5fd3e8">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">被链接最多</h2>
              <p class="a26-hero">{{ fmtInt(site.citations.citing) }}</p>
              <p class="a26-sub">篇新作链接了别人的作品</p>
            </div>
            <div class="a26-flow">
              <div class="a26-card" style="--d: .8; --i: 0">
                <p class="a26-card-h">所有页面</p>
                <ol class="a26-rank">
                  <li v-for="w in site.citations.classics" :key="w.title">
                    <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink><span v-else class="t">{{ w.title }}</span>
                    <span class="m">{{ w.year }}</span>
                    <span class="r">{{ w.n }}</span>
                  </li>
                </ol>
              </div>
              <div v-if="site.citations.new.length" class="a26-card" style="--d: 1.3; --i: 1">
                <p class="a26-card-h">2026 年新作</p>
                <ol class="a26-rank small">
                  <li v-for="w in site.citations.new" :key="w.title">
                    <NuxtLink v-if="w.wid" :to="`/page/${w.wid}`" class="t">{{ w.title }}</NuxtLink><span v-else class="t">{{ w.title }}</span>
                    <span class="m" />
                    <span class="r">{{ w.n }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <!-- 说明 -->
        <section id="end" data-slide data-label="说明" data-hue="#b8bcc5" class="a26-slide" :class="on('end')" style="--hue: #b8bcc5">
          <div class="a26-wrap a26-split">
            <div class="a26-anchor">
              <h2 class="a26-title">说明</h2>
              <div class="a26-end-actions">
                <button type="button" class="a26-btn" @click="go(0)">回到开头</button>
                <button v-if="me" type="button" class="a26-btn ghost" @click="copyLink">{{ copied ? '链接已复制' : '复制个人页链接' }}</button>
                <NuxtLink to="/annual2025" class="a26-btn ghost">2025 年度总结</NuxtLink>
              </div>
            </div>
            <div class="a26-flow">
              <ul class="a26-card a26-method" style="--d: 1; --i: 0">
                <li>演示版数据到 {{ asOfLabel }}，正式版 12 月 25 日截止后重算。同比均为 1 月 1 日 – 12 月 14 日。</li>
                <li>作品、类别、高分只算 2026 年发布、目前还在站的页面。类别按标签：scp、故事、goi格式、wanderers、艺术作品、文章。</li>
                <li>投票按页面、用户、日期去重，只记到日期。2026 年 2 月 28 日和 7 月 14 日数据源中断，当天的票记到了次日。</li>
                <li>2025 年 9 月前，发出后很快被删的页面没有收录，所以不比较两年的发文数和删除数。</li>
                <li>“加入”“第一次活动”指第一次留下活动记录，不是注册时间。三个月回访率统计 1–5 月加入的账号。</li>
                <li>翻译 30 天票数只算 1–10 月发布的作品；原作读者可能早已读过原文。</li>
                <li>讨论区回复率不含新人报到区；竞赛横条为中间 80% 投稿的日期；新词至少出现在 12 篇、5 位作者的原创里，倍数为今年与 2021–2025 年的比例之比，已排除内容警告组件用语。</li>
                <li>被链接数不算同一作者互链和导航页。</li>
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
import type { A26Category, A26Site, A26User, A26Work } from '~/composables/useAnnual2026'
import { CAT_COLORS, CAT_ORDER, dayLabel, fmtGrowth, fmtInt, fmtPct } from '~/composables/useAnnual2026'
import { useAuth } from '~/composables/useAuth'

definePageMeta({ layout: 'blank' })
useHead({
  title: '2026 年度总结（预览）',
  meta: [{ name: 'description', content: 'SCP 中文站 2026 年度数据：作品构成、各类别、年度高分、翻译、投票、新用户、讨论区与竞赛，以及个人数据。' }]
})

const FIRST_TYPE_SHORT: Record<string, string> = { vote: '投票', forum_post: '发帖', revision: '编辑', attribution: '署名' }
const CAT_LABEL_KEY: Record<string, string> = { SCP: 'scp', 故事: 'tale', 'GoI 格式': 'goi', 被放逐者: 'wanderers', 流浪者: 'wanderers', 艺术: 'art', 文章: 'article' }
const catKey = (label: string) => CAT_LABEL_KEY[label] || ''
const catColorList = CAT_ORDER.map(c => CAT_COLORS[c])
const SHORT: Record<string, string> = { scp: 'SCP', tale: '故事', goi: 'GoI', wanderers: '被放逐者', art: '艺术', article: '文章' }

const { $bff } = useNuxtApp()
const { user: authUser } = useAuth()

const { data: siteData } = await useAsyncData('annual2026-site', () => ($bff as any)('/annual-summary/2026/site.json') as Promise<A26Site>)
const site = computed(() => siteData.value || null)
const asOfLabel = computed(() => (site.value ? isoLabel(site.value.asOf) : ''))
const liveTotal = computed(() => (site.value?.composition || []).reduce((a, c) => a + c.orig + c.transl, 0))

function isoLabel(iso: string) {
  const [, m, d] = iso.split('-').map(Number)
  return `${m} 月 ${d} 日`
}
function dayAfter(n: number) {
  return n === 0 ? '当天' : `第 ${n} 天`
}
const share = (n?: number) => fmtPct((n || 0) / (site.value?.newcomers.n || 1), 0)
const authorLine = (w: A26Work) => w.authors.map(a => a.name).join('、')

// ---------- 类别页 ----------
const catSlides = computed(() => {
  const c = site.value?.categories
  if (!c) return []
  const one = (k: string, label: string) => ({ id: `cat-${k}`, main: k, label, data: c[k] as A26Category, extra: null as A26Category | null, extraKey: '' })
  return [
    one('scp', 'SCP'), one('tale', '故事'), one('goi', 'GoI 格式'), one('wanderers', '被放逐者的图书馆'),
    { id: 'cat-art', main: 'art', label: '艺术作品', data: c.art as A26Category, extra: c.article as A26Category, extraKey: 'article' }
  ]
})
const topLists = computed(() => site.value ? [
  { label: '原创', works: site.value.topWorks.original },
  { label: '翻译', works: site.value.topWorks.translation }
] : [])
const compositionItems = computed(() => (site.value?.composition || []).map(c => ({
  label: SHORT[c.cat] || c.label, sub: fmtPct((c.orig + c.transl) / (liveTotal.value || 1), 0), up: c.orig, down: c.transl, color: CAT_COLORS[c.cat]
})))
const monthItems = (d: A26Category) => d.monthly.map((m, k) => ({ label: String(k + 1), up: m[0], down: m[1] }))
const funnel = computed(() => [
  { k: '新用户', v: site.value!.newcomers.n },
  { k: '发过帖', v: site.value!.newcomers.posted },
  { k: '发过作品', v: site.value!.newcomers.wrote }
])
const firstSteps = computed(() => {
  const t = site.value!.newcomers.firstType
  const vote = t.vote || 0
  const post = t.forum_post || 0
  return [{ k: '投票', v: vote }, { k: '发帖', v: post }, { k: '其他', v: Math.max(0, site.value!.newcomers.n - vote - post) }]
})
const monthMax = (d: A26Category) => Math.max(1, ...d.monthly.map(m => Math.max(m[0], m[1])))
const objMax = (d: A26Category) => Math.max(1, ...(d.objectClass || []).map(o => o[1]))
const mekkoAria = computed(() => (site.value?.composition || []).map(c => `${c.label} 原创 ${c.orig} 翻译 ${c.transl}`).join('，'))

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
const eraLead = computed(() => {
  const s = me.value?.votes?.oldShare
  if (s == null || !me.value?.votes?.eras) return null
  const m = me.value.votes.siteOldMedian ?? 0
  return s >= 0.5 ? { share: s, site: m, label: '2026 年以前的页面' } : { share: 1 - s, site: 1 - m, label: '今年的新页面' }
})
const catMax = computed(() => Math.max(1, ...(me.value?.votes?.cats || []).map(c => c[1])))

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
const cohortLabel = (l: string) => (/年/.test(l) ? l.replace('及以前', '及更早') : `${l} 年加入`)
const strataAria = computed(() => strata.value.map(c => `${cohortLabel(c.label)} ${fmtPct(c.share)}`).join('，'))
const archYears = computed(() => site.value!.archive.byYear.filter(y => y.year < 2026))
const archMax = computed(() => Math.max(1, ...archYears.value.map(y => y.votes)))
const archAria = computed(() => archYears.value.map(y => `${y.year} 年 ${y.votes} 票`).join('，'))
const forumPeak = computed(() => { const h = site.value!.forum.hours; return h.indexOf(Math.max(...h)) })
const forumLow = computed(() => { const h = site.value!.forum.hours; return h.indexOf(Math.min(...h)) })
const forumRows = computed(() => [...site.value!.forum.response].sort((a, b) => b.rate - a.rate).slice(0, 8))
const contestEntries = computed(() => site.value!.contests.reduce((a, c) => a + c.entries, 0))
const wordMax = computed(() => Math.max(1, ...site.value!.words.map(w => w.authors)))
const wordSize = (a: number) => (0.6 + 0.4 * (a / wordMax.value)).toFixed(3)

// ---------- 翻页 ----------
const deckRef = ref<HTMLElement | null>(null)
const slides = ref<{ id: string; label: string; hue: string }[]>([])
const active = ref(0)
const seen = ref<Record<string, boolean>>({})
const jsReady = ref(false)
const copied = ref(false)
const indexOpen = ref(false)
const curHue = computed(() => slides.value[active.value]?.hue || '#f3f1ec')
let io: IntersectionObserver | null = null

const pad = (n: number) => String(n).padStart(2, '0')
const on = (id: string) => ({ on: !!seen.value[id] })
const isOn = (id: string) => !!seen.value[id]

function collect() {
  const deck = deckRef.value
  if (!deck) return
  const els = Array.from(deck.querySelectorAll<HTMLElement>('[data-slide]'))
  slides.value = els.map(el => ({ id: el.id, label: el.dataset.label || '', hue: el.dataset.hue || '#f3f1ec' }))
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
 * 版式：深色底上的彩色数据海报。每页一个主题色 --hue（类别页用类别色），
 * 大号数字、图表与背景光晕都取自它；翻页时整页的主色随之切换。
 * 左侧标题区几乎不动，右侧卡片随滚动按深度 --d 流动（CSS view-timeline）。
 */
.a26 {
  --bg: #0e0f13; --a26-card: #16181e; --a26-card2: #1c1f26;
  --a26-ink: #f3f1ec; --a26-ink2: #b5b9c2; --a26-mute: #7f8590; --a26-rule: rgba(255, 255, 255, .08); --a26-h0: #20232a; --a26-dim: #4a4f59;
  --a26-sans: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", system-ui, sans-serif;
  --a26-mono: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --a26-top: 56px; --a26-travel: 120px; --a26-ease: cubic-bezier(.2, .8, .2, 1);
  position: fixed; inset: 0; color: var(--a26-ink); background: var(--bg); font-family: var(--a26-sans); -webkit-font-smoothing: antialiased; color-scheme: dark;
}
@media (max-width: 900px) { .a26 { --a26-travel: 48px; } }
.a26 a { color: inherit; text-decoration: none; background-image: linear-gradient(currentColor, currentColor); background-size: 0 1px; background-position: 0 100%; background-repeat: no-repeat; transition: background-size .3s var(--a26-ease); }
.a26 a:hover { background-size: 100% 1px; }
.a26 :focus-visible { outline: 2px solid var(--hue, #fff); outline-offset: 2px; }

/* 每页派生色（必须声明在页面元素上，才能用到该页自己的 --hue） */
.a26-slide, .a26-index-item {
  --hue: #f3f1ec;
  --a26-accent: var(--hue); --a26-bar: var(--hue);
  --a26-h1: color-mix(in oklab, var(--hue) 30%, var(--bg)); --a26-h2: color-mix(in oklab, var(--hue) 46%, var(--bg));
  --a26-h3: color-mix(in oklab, var(--hue) 64%, var(--bg)); --a26-h4: color-mix(in oklab, var(--hue) 82%, var(--bg)); --a26-h5: var(--hue);
}

/* 顶栏 */
.a26-top { position: absolute; z-index: 20; top: 0; left: 0; right: 0; height: calc(var(--a26-top) + env(safe-area-inset-top, 0px));
  padding: env(safe-area-inset-top, 0px) max(20px, env(safe-area-inset-right, 0px)) 0 max(20px, env(safe-area-inset-left, 0px));
  display: flex; align-items: center; gap: 14px; font-size: 13px; pointer-events: none; }
.a26-top > * { pointer-events: auto; }
.a26-brand { font-weight: 800; letter-spacing: .03em; }
.a26-top-meta { color: var(--a26-mute); }
.a26-top-meta::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--cur); margin-right: 8px; transition: background .5s; vertical-align: 1px; }
.a26-index-btn { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; height: 34px; padding: 0 12px 0 14px; border-radius: 999px; border: 1px solid var(--a26-rule);
  background: rgba(22, 24, 30, .7); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); color: var(--a26-ink); font: inherit; font-size: 13px; cursor: pointer; transition: border-color .2s, transform .2s var(--a26-ease); }
.a26-index-btn:hover { border-color: var(--cur); }
.a26-index-btn:active { transform: scale(.97); }
.a26-index-btn .cnt { font-family: var(--a26-mono); font-size: 12px; color: var(--a26-ink2); font-variant-numeric: tabular-nums; }
.a26-index-btn .cnt i { font-style: normal; color: var(--a26-mute); margin: 0 3px; }

/* 目录 */
.a26-index { position: absolute; inset: 0; z-index: 30; display: grid; place-items: start end; padding: calc(var(--a26-top) + 8px) max(16px, env(safe-area-inset-right, 0px)) 16px max(16px, env(safe-area-inset-left, 0px));
  background: rgba(8, 9, 12, .55); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.a26-index-panel { width: min(600px, 100%); max-height: calc(100dvh - var(--a26-top) - 32px); overflow-y: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 10px;
  border-radius: 20px; background: var(--a26-card); border: 1px solid var(--a26-rule); box-shadow: 0 30px 80px -30px rgba(0, 0, 0, .8); }
.a26-index-item { --hue: var(--h); display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-radius: 12px; border: 0; background: transparent; color: var(--a26-ink); font: inherit; font-size: 15px; text-align: left; cursor: pointer;
  transition: background .15s, transform .35s var(--a26-ease), opacity .35s ease; transition-delay: 0s, calc(var(--i) * 16ms), calc(var(--i) * 16ms); }
.a26-index-item::before { content: ""; width: 10px; height: 10px; border-radius: 3px; background: var(--hue); flex: none; }
.a26-index-item:hover { background: color-mix(in oklab, var(--hue) 12%, transparent); }
.a26-index-item.cur { background: color-mix(in oklab, var(--hue) 18%, transparent); }
.a26-index-item .n { font-family: var(--a26-mono); font-size: 12px; color: var(--a26-mute); }
.a26-index-enter-active, .a26-index-leave-active { transition: opacity .25s ease; }
.a26-index-enter-active .a26-index-panel, .a26-index-leave-active .a26-index-panel { transition: transform .35s var(--a26-ease), opacity .25s ease; transform-origin: top right; }
.a26-index-enter-from, .a26-index-leave-to { opacity: 0; }
.a26-index-enter-from .a26-index-panel, .a26-index-leave-to .a26-index-panel { transform: translateY(-8px) scale(.97); opacity: 0; }
.a26-index-enter-from .a26-index-item { transform: translateY(6px); opacity: 0; }

/* 翻页容器与页面 */
.a26-deck { position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scroll-snap-type: y mandatory; }
@media (pointer: coarse), (max-height: 640px) { .a26-deck { scroll-snap-type: y proximity; } }
.a26-slide { position: relative; min-height: 100dvh; scroll-snap-align: start; display: grid; align-content: center; overflow: clip;
  padding: calc(var(--a26-top) + env(safe-area-inset-top, 0px) + 16px) max(20px, env(safe-area-inset-right, 0px)) calc(44px + env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px));
  background:
    radial-gradient(ellipse 60% 55% at 88% 12%, color-mix(in oklab, var(--hue) 17%, transparent), transparent 70%),
    radial-gradient(ellipse 50% 45% at 6% 96%, color-mix(in oklab, var(--hue) 9%, transparent), transparent 70%),
    var(--bg); }
@media (min-width: 1024px) { .a26-slide { padding-left: 64px; padding-right: 64px; } }
.a26-wrap { position: relative; z-index: 1; width: 100%; max-width: 1200px; margin: 0 auto; display: grid; gap: 28px; min-width: 0; }
.a26-split { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 64px; align-items: center; }
@media (max-width: 900px) { .a26-split { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
.a26-anchor { display: grid; gap: 14px; align-content: start; min-width: 0; }
.a26-flow { display: grid; gap: 14px; min-width: 0; margin: 0; padding: 0; list-style: none; }
.a26-card { position: relative; background: linear-gradient(180deg, color-mix(in oklab, var(--hue) 5%, var(--a26-card)), var(--a26-card)); border: 1px solid var(--a26-rule); border-radius: 18px; padding: 18px 20px; min-width: 0; margin: 0;
  box-shadow: 0 1px 0 rgba(255, 255, 255, .04) inset, 0 24px 50px -30px rgba(0, 0, 0, .9); transition: border-color .3s, transform .3s var(--a26-ease); }
@media (hover: hover) { .a26-card:hover { border-color: color-mix(in oklab, var(--hue) 40%, transparent); transform: translateY(-2px); } }
.a26-card-h { margin: 0 0 12px; font-size: 12.5px; letter-spacing: .02em; color: var(--a26-mute); }
.a26-card-h.row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 16px; }
.a26-card-h .dot { width: 10px; height: 10px; border-radius: 3px; }

/* 文字 */
.a26-kicker { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: .06em; color: var(--hue); }
.a26-title { margin: 0; font-weight: 800; font-size: clamp(34px, 4vw, 56px); line-height: 1.1; letter-spacing: -.02em; word-break: keep-all; overflow-wrap: anywhere; }
.a26-title.big { font-size: clamp(40px, 5.4vw, 76px); overflow-wrap: break-word; }
.a26-title.big.long { font-size: clamp(32px, 3.8vw, 54px); }
.a26-title.big.xlong { font-size: clamp(26px, 2.8vw, 40px); }
.a26-sub { margin: 0; font-size: clamp(15px, 1.25vw, 17px); line-height: 1.7; color: var(--a26-ink2); max-width: 34em; }
.a26-sub.small { font-size: 13.5px; color: var(--a26-mute); }
.a26-mini { margin: 0 0 10px; font-size: 13px; color: var(--a26-ink2); }
.a26-hero { margin: 4px 0 6px; font-weight: 850; font-size: clamp(84px, 11vw, 168px); line-height: .95; letter-spacing: -.055em; color: var(--hue); font-variant-numeric: tabular-nums; }

/* ---------- 滚动驱动的流动 ---------- */
@keyframes a26-flow {
  0% { translate: 0 calc(var(--d, 1) * var(--a26-travel)); opacity: 0; scale: .96; }
  26%, 74% { translate: 0 0; opacity: 1; scale: 1; }
  100% { translate: 0 calc(var(--d, 1) * var(--a26-travel) * -1); opacity: 0; scale: .985; }
}
@keyframes a26-anchor {
  0% { translate: 0 calc(var(--a26-travel) * .3); opacity: 0; }
  30%, 70% { translate: 0 0; opacity: 1; }
  100% { translate: 0 calc(var(--a26-travel) * -.3); opacity: 0; }
}
@supports (animation-timeline: view()) {
  .a26-slide { view-timeline: --a26-slide block; }
  .a26-anchor, .a26-flow > *, .a26-band-text { animation-timing-function: linear; animation-fill-mode: both; animation-timeline: --a26-slide; animation-range: cover 0% cover 100%; }
  .a26-anchor, .a26-band-text { animation-name: a26-anchor; }
  .a26-flow > * { animation-name: a26-flow; }
  .a26-cover .a26-anchor { animation-name: none; }
}
@supports not (animation-timeline: view()) {
  .a26-flow > * { transition: opacity .6s ease, translate .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 90ms); }
  .a26-js .a26-slide:not(.on) .a26-flow > * { opacity: 0; translate: 0 32px; }
}

/* ---------- 进入视口后的入场 ---------- */
.a26-hero { transition: opacity .7s ease, transform .9s var(--a26-ease), filter .7s ease; }
.a26-js .a26-slide:not(.on) .a26-hero { opacity: 0; transform: translateY(24px) scale(.94); filter: blur(10px); }
.a26-grow { transform-origin: left center; transition: transform .75s var(--a26-ease); transition-delay: calc(var(--i, 0) * 45ms + 150ms); }
.a26-rise { transform-origin: bottom center; transition: transform .75s var(--a26-ease); transition-delay: calc(var(--i, 0) * 35ms + 150ms); }
.a26-js .a26-slide:not(.on) .a26-grow { transform: scaleX(0); }
.a26-js .a26-slide:not(.on) .a26-rise { transform: scaleY(0); }
.a26-js .a26-cal:not(.on) .a26-cal-month { opacity: 0; transform: translateY(10px) scale(.96); }
.a26-js .a26-clock:not(.on) .bar { transform: scale(.35); opacity: 0; }
.a26-js .a26-tl:not(.on) .a26-tl-bar { transform: scaleX(0); }
.a26-strata .layer { transform-origin: left center; transition: transform .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 70ms + 120ms); }
.a26-js .a26-slide:not(.on) .a26-strata .layer { transform: scaleX(.05); }
.a26-seg-part { transform-origin: left center; transition: transform .6s var(--a26-ease); transition-delay: calc(var(--i, 0) * 60ms + 120ms); }
.a26-js .a26-slide:not(.on) .a26-seg-part { transform: scaleX(0); }
.a26-numgrid > li > b { transition: opacity .6s ease, transform .8s var(--a26-ease); transition-delay: calc(var(--i, 0) * 60ms + 100ms); }
.a26-js .a26-slide:not(.on) .a26-numgrid > li > b { opacity: 0; transform: translateY(18px); }
.a26-band { transform-origin: left center; transition: transform .9s var(--a26-ease); }
.a26-js .a26-slide:not(.on) .a26-band { transform: scaleX(.2); }
.a26-catname { transition: opacity .6s ease, transform .9s var(--a26-ease); transition-delay: .15s; }
.a26-js .a26-slide:not(.on) .a26-catname { opacity: 0; transform: translateX(-40px); }

/* 封面 */
.a26-cover-grid { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 56px; align-items: center; }
@media (max-width: 900px) { .a26-cover-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; } }
.a26-cover-main { display: grid; gap: 22px; min-width: 0; }
.a26-cover-year { margin: 0; display: flex; font-weight: 900; font-size: clamp(96px, 12.5vw, 200px); line-height: .8; letter-spacing: -.06em; }
.a26-cover-year .digit { display: inline-block; animation: a26-digit .9s var(--a26-ease) both; animation-delay: calc(var(--i) * 70ms + 80ms); }
@keyframes a26-digit { from { opacity: 0; transform: translateY(.28em) rotate(-4deg); filter: blur(8px); } to { opacity: 1; transform: none; filter: none; } }
.a26-cover-stats { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px 28px; }
.a26-cover-stats li { display: grid; gap: 2px; animation: a26-up .7s var(--a26-ease) both; }
.a26-cover-stats li:nth-child(1) { animation-delay: .45s; } .a26-cover-stats li:nth-child(2) { animation-delay: .55s; } .a26-cover-stats li:nth-child(3) { animation-delay: .65s; }
.a26-cover-stats b { font-size: clamp(26px, 2.6vw, 38px); font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.a26-cover-stats span { font-size: 13px; color: var(--a26-mute); }
@keyframes a26-up { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.a26-cover-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.a26-cover-art { margin: 0; display: grid; gap: 12px; min-width: 0; }
.a26-cover-mosaic { height: min(62vh, 560px); }
.a26-cover-art figcaption { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: var(--a26-ink2); }
.a26-cover-art .chip { display: inline-flex; align-items: center; gap: 6px; }
.a26-cover-art .chip i { width: 10px; height: 10px; border-radius: 3px; }
.a26-cover-art .hint { color: var(--a26-mute); flex-basis: 100%; }
@media (max-width: 900px) { .a26-cover-mosaic { height: 30vh; } }

/* 按钮 */
.a26-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 44px; padding: 0 22px; border-radius: 999px; border: 1px solid var(--a26-ink); background: var(--a26-ink); color: var(--bg) !important;
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; white-space: nowrap; background-image: none !important; transition: transform .2s var(--a26-ease), background .2s, border-color .2s, color .2s; }
.a26-btn.ghost { background: transparent; color: var(--a26-ink) !important; border-color: rgba(255, 255, 255, .22); }
.a26-btn:not(:disabled):hover { background: var(--hue); border-color: var(--hue); color: var(--bg) !important; }
.a26-btn:active { transform: scale(.97); }
.a26-btn:disabled { opacity: .5; cursor: default; }

/* 全站数字 */
.a26-numgrid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; border-top: 1px solid var(--a26-rule); }
.a26-numgrid > li { display: grid; gap: 6px; padding: 24px 20px 22px 0; border-bottom: 1px solid var(--a26-rule); min-width: 0; }
.a26-numgrid > li:not(:nth-child(4n)) { border-right: 1px solid var(--a26-rule); }
.a26-numgrid > li:not(:nth-child(4n + 1)) { padding-left: 20px; }
.a26-numgrid .k { font-size: 13px; color: var(--a26-mute); }
.a26-numgrid b { font-size: clamp(30px, 3.4vw, 52px); font-weight: 850; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.a26-numgrid .chg { justify-self: start; font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: var(--a26-h0); color: var(--a26-ink2); }
.a26-numgrid .chg.up { background: color-mix(in oklab, var(--hue) 18%, transparent); color: var(--hue); }
@media (max-width: 760px) { .a26-numgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .a26-numgrid > li:nth-child(n) { border-right: 0; padding-left: 0; } .a26-numgrid > li:nth-child(odd) { border-right: 1px solid var(--a26-rule); } .a26-numgrid > li:nth-child(even) { padding-left: 16px; } }

/* 作品构成 */
.a26-card.a26-plain { padding: 22px 24px 18px; }

/* 类别页 */
.a26-catslide { --band: clamp(300px, 34vw, 520px); padding-left: 0; }
.a26-band { position: absolute; z-index: 0; left: 0; top: 0; bottom: 0; width: var(--band); background: linear-gradient(160deg, color-mix(in oklab, var(--hue) 88%, #fff 0%), color-mix(in oklab, var(--hue) 62%, #000)); }
.a26-catgrid { position: relative; z-index: 1; display: grid; grid-template-columns: var(--band) minmax(0, 1fr); gap: 48px; align-items: center; width: 100%; max-width: calc(1200px + var(--band)); }
.a26-band-text { display: grid; gap: 18px; padding: 0 40px 0 max(24px, env(safe-area-inset-left, 0px)); color: #fff; min-width: 0; }
.a26-band-text .a26-kicker { color: rgba(255, 255, 255, .75); }
.a26-catname { margin: 0; font-weight: 900; font-size: clamp(54px, 7vw, 118px); line-height: .92; letter-spacing: -.04em; word-break: keep-all; overflow-wrap: anywhere; text-shadow: 0 2px 30px rgba(0, 0, 0, .15); }
.a26-bandstats { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; }
.a26-bandstats dt { font-size: 12.5px; color: rgba(255, 255, 255, .72); }
.a26-bandstats dd { margin: 2px 0 0; font-size: clamp(24px, 2.4vw, 34px); font-weight: 850; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.a26-catcards { grid-template-columns: repeat(2, minmax(0, 1fr)); padding-right: 0; }
.a26-catcards .wide { grid-row: span 2; }
@media (min-width: 1024px) { .a26-catcards { margin-right: 64px; } }
@media (max-width: 900px) {
  .a26-catslide { padding-left: max(20px, env(safe-area-inset-left, 0px)); }
  .a26-band { right: 0; width: auto; bottom: auto; height: 300px; }
  .a26-catgrid { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .a26-band-text { padding: 0; min-height: 220px; align-content: end; }
  .a26-catcards { grid-template-columns: minmax(0, 1fr); }
  .a26-catcards .wide { grid-row: auto; }
}

/* 列表 */
.a26-rank { list-style: none; margin: 0; padding: 0; display: grid; counter-reset: a26; }
.a26-rank li { counter-increment: a26; display: grid; grid-template-columns: 1.6em minmax(0, 1fr) auto; grid-template-areas: "n t r" ". m r"; column-gap: 10px; row-gap: 1px; align-items: baseline; padding: 9px 8px; margin: 0 -8px; border-radius: 10px; transition: background .15s; }
.a26-rank li + li { border-top: 1px solid var(--a26-rule); }
.a26-rank li:hover { background: color-mix(in oklab, var(--hue) 9%, transparent); }
.a26-rank li::before { content: counter(a26); grid-area: n; font-size: 12px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }
.a26-rank li:nth-child(1)::before { color: var(--hue); font-weight: 800; }
.a26-rank .t { grid-area: t; font-size: 15px; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.a26-rank .m { grid-area: m; font-size: 12px; color: var(--a26-mute); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.a26-rank .r { grid-area: r; font-size: 17px; font-weight: 800; color: var(--hue); font-variant-numeric: tabular-nums; align-self: center; }
.a26-rank .dot { display: none; }
.a26-rank.podium li { grid-template-columns: 1.6em 10px minmax(0, 1fr) auto; grid-template-areas: "n d t r" ". . m r"; }
.a26-rank.podium .dot { display: block; grid-area: d; width: 8px; height: 8px; border-radius: 2px; align-self: center; }
.a26-rank.podium li:nth-child(-n+3) .t { font-size: 17px; }
.a26-rank.small .t { font-size: 14px; }
.a26-people { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.a26-people li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: baseline; font-size: 14px; }
.a26-people .t { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.a26-people .m { font-size: 12px; color: var(--a26-mute); }
.a26-people .r { font-weight: 800; color: var(--hue); font-variant-numeric: tabular-nums; }
.a26-duo { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 760px) { .a26-duo { grid-template-columns: minmax(0, 1fr); } }

/* 表单式列表 */
.a26-sheet > div { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--a26-rule); }
.a26-sheet > div:first-child { padding-top: 2px; }
.a26-sheet > div:last-child { border-bottom: 0; padding-bottom: 2px; }
.a26-sheet dt { font-size: 13px; color: var(--a26-mute); padding-top: 4px; }
.a26-sheet dd { margin: 0; font-size: clamp(15px, 1.25vw, 17px); line-height: 1.7; color: var(--a26-ink2); }
.a26-sheet dd b { color: var(--hue); font-size: 1.35em; font-weight: 850; font-variant-numeric: tabular-nums; }
@media (max-width: 520px) { .a26-sheet > div { grid-template-columns: minmax(0, 1fr); gap: 0; } }

/* 小键值组 */
.a26-kv { display: flex; flex-wrap: wrap; gap: 14px 28px; margin-top: 6px; }
.a26-kv > div { display: grid; gap: 2px; }
.a26-kv b { font-size: clamp(24px, 2.4vw, 34px); font-weight: 850; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.a26-kv span { font-size: 12.5px; color: var(--a26-mute); }

/* 横向条 */
.a26-hbars { display: grid; gap: 10px; }
.a26-hbars.tight { gap: 7px; }
.a26-hbars .row { display: grid; grid-template-columns: 5.5em minmax(0, 1fr) 3em; align-items: center; gap: 12px; font-size: 13.5px; }
.a26-hbars.wide .row { grid-template-columns: 7.5em minmax(0, 1fr) 3em; }
.a26-hbars .lab { color: var(--a26-ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.a26-hbars .track { height: 9px; background: var(--a26-h0); border-radius: 999px; overflow: hidden; }
.a26-hbars .track i { display: block; height: 100%; background: color-mix(in oklab, var(--hue) 55%, var(--bg)); border-radius: 999px; }
.a26-hbars .row.hl .track i, .a26-hbars.tight .track i { background: var(--hue); }
.a26-hbars .row.hl .lab { color: var(--a26-ink); font-weight: 700; }
.a26-hbars .val { text-align: right; font-variant-numeric: tabular-nums; color: var(--a26-ink); }

/* 成对条 */
.a26-pairs { display: grid; gap: 11px; }
.a26-pairs .row { display: grid; grid-template-columns: 3.2em minmax(0, 1fr); gap: 12px; align-items: center; }
.a26-pairs .lab { font-size: 13.5px; color: var(--a26-ink2); }
.a26-pairs .bars { display: grid; gap: 3px; }
.a26-pairs .track { display: flex; align-items: center; gap: 8px; height: 10px; }
.a26-pairs .track i { display: block; height: 100%; min-width: 3px; border-radius: 999px; }
.a26-pairs .track em { font-style: normal; font-size: 12px; color: var(--a26-ink2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.a26-pairs .track em small { font-size: 11px; color: var(--a26-mute); }
.a26 i.dim { background: var(--a26-dim); }
.a26 i.solid { background: var(--hue); }
.a26 i.soft { background: color-mix(in oklab, var(--hue) 40%, var(--bg)); }
.a26-legend { display: inline-flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--a26-ink2); }
.a26-legend span { display: inline-flex; align-items: center; gap: 6px; }
.a26-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }

/* 对比大数 */
.a26-vs .pair { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px 44px; }
.a26-vs .pair span { display: grid; gap: 4px; font-size: 13.5px; color: var(--a26-ink2); }
.a26-vs .pair b { font-size: clamp(54px, 6.5vw, 88px); font-weight: 850; line-height: .9; letter-spacing: -.045em; color: var(--a26-ink); }
.a26-vs .pair b.hue { color: var(--hue); }

/* 投票者分层 */
.a26-card.a26-strata { display: flex; flex-direction: column; gap: 3px; padding: 10px; height: min(56vh, 440px); }
.a26-strata .layer { flex-basis: 0; display: flex; justify-content: space-between; align-items: center; padding: 0 16px; min-height: 30px; font-size: 14px; border-radius: 10px; }
.a26-strata .val { font-weight: 850; font-size: clamp(16px, 1.8vw, 22px); font-variant-numeric: tabular-nums; }
.a26-strata .s0 { background: var(--a26-h5); color: #0e0f13; } .a26-strata .s1 { background: var(--a26-h4); color: #0e0f13; }
.a26-strata .s2 { background: var(--a26-h3); color: #fff; } .a26-strata .s3 { background: var(--a26-h2); color: #fff; } .a26-strata .s4 { background: var(--a26-h1); color: #fff; }

/* 年份柱 */
.a26-cols { display: flex; align-items: flex-end; gap: 5px; height: 130px; margin-top: 12px; }
.a26-cols .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 100%; gap: 6px; min-width: 0; }
.a26-cols .col i { display: block; width: 100%; max-width: 20px; background: var(--hue); border-radius: 5px 5px 2px 2px; }
.a26-cols .col em { font-style: normal; font-family: var(--a26-mono); font-size: 10.5px; color: var(--a26-mute); }

/* 个人年代分段条 */
.a26-seg { display: flex; gap: 3px; height: 46px; margin-bottom: 12px; }
.a26-seg-part { display: flex; align-items: center; padding: 0 10px; min-width: 0; border-radius: 10px; font-size: 13px; }
.a26-seg-part.empty { display: none; }
.a26 .s0 { --c: var(--a26-h5); } .a26 .s1 { --c: var(--a26-h4); } .a26 .s2 { --c: var(--a26-h3); } .a26 .s3 { --c: var(--a26-h2); } .a26 .s4 { --c: var(--a26-h1); }
.a26-seg-part { background: var(--c); color: #fff; }
.a26-seg-part.s0, .a26-seg-part.s1 { color: #0e0f13; }
.a26-legend i.s0, .a26-legend i.s1, .a26-legend i.s2, .a26-legend i.s3, .a26-legend i.s4 { background: var(--c); }

/* 新用户漏斗 */
.a26-funnel { display: grid; gap: 12px; }
.a26-funnel .frow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: "bar bar bar" "lab b em"; gap: 4px 10px; align-items: baseline; }
.a26-funnel .bar { grid-area: bar; height: 26px; border-radius: 8px; background: var(--a26-h0); overflow: hidden; }
.a26-funnel .bar i { display: block; height: 100%; width: var(--w); min-width: 4px; background: var(--hue); border-radius: 8px; }
.a26-funnel .frow:nth-child(2) .bar i { background: var(--a26-h4); } .a26-funnel .frow:nth-child(3) .bar i { background: var(--a26-h3); }
.a26-funnel .lab { grid-area: lab; font-size: 13.5px; color: var(--a26-ink2); }
.a26-funnel .frow b { grid-area: b; font-size: 20px; font-weight: 850; font-variant-numeric: tabular-nums; }
.a26-funnel .frow em { grid-area: em; font-style: normal; font-size: 13px; color: var(--hue); font-weight: 700; min-width: 3em; text-align: right; }
.a26-funnel .fsplit, .a26-funnel .fret { border-top: 1px solid var(--a26-rule); padding-top: 12px; }
.a26-funnel .fsplit .a26-card-h, .a26-funnel .fret .a26-card-h { margin-bottom: 8px; }
.a26-funnel .segs { display: flex; gap: 3px; height: 30px; }
.a26-funnel .segs span { flex-basis: 0; display: flex; align-items: center; padding: 0 10px; border-radius: 8px; min-width: 6px; font-size: 12.5px; transform-origin: left center; transition: transform .7s var(--a26-ease); transition-delay: calc(var(--i, 0) * 70ms + 150ms); }
.a26-funnel .segs .s0 { background: var(--hue); color: #0e0f13; } .a26-funnel .segs .s1 { background: var(--a26-h3); color: #fff; } .a26-funnel .segs .s2 { background: var(--a26-h1); }
.a26-js .a26-slide:not(.on) .a26-funnel .segs span { transform: scaleX(0); }
.a26-funnel .rrow { display: grid; grid-template-columns: 3em minmax(0, 1fr) 3em; gap: 10px; align-items: center; font-size: 13px; color: var(--a26-ink2); margin-top: 6px; }
.a26-funnel .rrow .track { height: 10px; border-radius: 999px; background: var(--a26-h0); overflow: hidden; }
.a26-funnel .rrow .track i { display: block; height: 100%; background: var(--hue); border-radius: 999px; }
.a26-funnel .rrow.dim .track i { background: var(--a26-dim); }
.a26-funnel .rrow b { text-align: right; font-variant-numeric: tabular-nums; color: var(--a26-ink); }

/* 讨论区钟面卡片 */
.a26-clockval { margin: 0 0 6px; font-size: 13px; color: var(--a26-ink2); }
.a26-clockval b { font-size: 26px; font-weight: 850; color: var(--hue); font-variant-numeric: tabular-nums; margin-right: 2px; }
.a26-clockval.dim b { color: var(--a26-ink2); font-size: 20px; }
.a26-clockcard { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr); gap: 20px; align-items: center; }
.a26-clockcard .a26-clock { max-width: 220px; }
@media (max-width: 520px) { .a26-clockcard { grid-template-columns: minmax(0, 1fr); justify-items: center; } }

/* 新词 */
.a26-words { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); align-items: start; }
.a26-words .a26-card { display: grid; gap: 6px; padding: 22px 22px; }
.a26-words .w { font-weight: 900; font-size: calc(var(--s) * clamp(42px, 4.4vw, 66px)); line-height: 1.05; letter-spacing: -.02em; white-space: nowrap; color: var(--hue); }
.a26-words .m { font-size: 13px; color: var(--a26-ink2); }
.a26-words .k { font-size: 12.5px; color: var(--a26-mute); }
.a26-words .k b { color: var(--a26-ink); }
.a26-words .a26-card:nth-child(even) { margin-top: 30px; }
@media (max-width: 600px) { .a26-words .a26-card:nth-child(even) { margin-top: 0; } }

/* 说明 */
.a26-method { padding-left: 2.2em !important; display: grid; gap: 10px; color: var(--a26-ink2); font-size: 14px; line-height: 1.7; }
.a26-end-actions { display: flex; flex-wrap: wrap; gap: 10px; }

@media (max-width: 600px) {
  .a26-top-meta { display: none; }
  .a26-slide { padding-bottom: calc(60px + env(safe-area-inset-bottom, 0px)); }
  .a26-card { padding: 16px; border-radius: 16px; }
  .a26-card.a26-strata { height: 340px; }
}

@media (prefers-reduced-motion: reduce) {
  .a26 *, .a26 *::before { animation: none !important; transition: none !important; }
  .a26-js .a26-slide:not(.on) .a26-grow, .a26-js .a26-slide:not(.on) .a26-rise, .a26-js .a26-slide:not(.on) .a26-seg-part,
  .a26-js .a26-slide:not(.on) .a26-strata .layer, .a26-js .a26-clock:not(.on) .bar, .a26-js .a26-tl:not(.on) .a26-tl-bar,
  .a26-js .a26-cal:not(.on) .a26-cal-month, .a26-js .a26-slide:not(.on) .a26-hero, .a26-js .a26-slide:not(.on) .a26-numgrid > li > b,
  .a26-js .a26-slide:not(.on) .a26-band, .a26-js .a26-slide:not(.on) .a26-catname,
  .a26-js .a26-slide:not(.on) .a26-flow > * { transform: none; opacity: 1; translate: none; filter: none; }
}
</style>
