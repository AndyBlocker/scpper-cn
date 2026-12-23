#!/bin/bash
# 只读导出（可重复运行）。用法：export.sh <AS_OF yyyy-mm-dd，含当天> <输出目录>
set -euo pipefail
S=$(cd "$(dirname "$0")" && pwd); AS_OF=$1; DS=$2; mkdir -p "$DS"; cd "$DS"
END=$(date -d "$AS_OF +1 day" +%F)
# 每项都用 { …; } & 放进后台：等到的是整条管道的结果，psql 中途失败也会让脚本退出
q() { "$S/q.sh" -c "copy ($1) to stdout csv header"; }
{ q "select distinct pv.\"pageId\" page_id, coalesce(v.\"userId\"::text, 'anon:'||v.\"anonKey\") who, date_trunc('day', v.timestamp)::date d, v.direction dir from \"Vote\" v join \"PageVersion\" pv on pv.id=v.\"pageVersionId\" where v.timestamp < '$END'" | gzip -1 > votes_all.csv.gz; } & P1=$!
{ q "select p.id page_id, p.\"wikidotId\" wid, p.\"currentUrl\" url, p.\"isDeleted\" is_deleted,
 (p.\"firstPublishedAt\" + interval '8 hour') pub_local,
 lv.title, lv.category, array_to_string(lv.tags,'|') tags, lv.rating, lv.\"voteCount\" vote_count, lv.\"commentCount\" comment_count, lv.\"revisionCount\" rev_count,
 length(coalesce(lv.source,'')) src_len, length(coalesce(lv.\"textContent\",'')) txt_len,
 (select min(pv2.\"validFrom\") + interval '8 hour' from \"PageVersion\" pv2 where pv2.\"pageId\"=p.id and pv2.\"isDeleted\") deleted_local,
 (select string_agg(distinct a.\"userId\"::text || ':' || a.type, '|') from \"Attribution\" a where a.\"pageVerId\" = (
     select a2.\"pageVerId\" from \"Attribution\" a2 join \"PageVersion\" pv3 on pv3.id=a2.\"pageVerId\" where pv3.\"pageId\"=p.id and a2.\"userId\" is not null order by a2.\"pageVerId\" desc limit 1)
   and a.\"userId\" is not null) attrs
from \"Page\" p
left join lateral (select * from \"PageVersion\" pv where pv.\"pageId\"=p.id and not pv.\"isDeleted\" order by (pv.\"validTo\" is null) desc, (pv.rating is not null) desc, pv.id desc limit 1) lv on true" | gzip -1 > pages.csv.gz; } & P3=$!
# 同一次编辑在多个 PageVersion 下各有一行；2026-04 初约 950 次编辑另有一份时间多 8 小时的副本，取较早的（UTC）
{ q "select distinct on (pv.\"pageId\", r.\"wikidotId\") pv.\"pageId\" page_id, r.\"wikidotId\" rev_id, (r.timestamp + interval '8 hour') ts_local, r.type, r.\"userId\" user_id from \"Revision\" r join \"PageVersion\" pv on pv.id=r.\"pageVersionId\" where r.timestamp >= '2024-12-31 16:00' and r.timestamp + interval '8 hour' < '$END' order by pv.\"pageId\", r.\"wikidotId\", r.timestamp, pv.id desc" | gzip -1 > revs.csv.gz; } & P4=$!
{ q "select fp.id post_id, fp.\"threadId\" thread_id, fp.\"parentId\" parent_id, fp.\"createdByWikidotId\" author_wid, fp.\"createdByType\" author_type, (fp.\"createdAt\" + interval '8 hour') ts_local,
 length(regexp_replace(coalesce(fp.\"textHtml\",''), '<[^>]+>', '', 'g')) text_len, t.\"pageId\" thread_page_id, c.title cat, t.title thread_title, t.\"createdByWikidotId\" thread_author_wid
from \"ForumPost\" fp join \"ForumThread\" t on t.id=fp.\"threadId\" join \"ForumCategory\" c on c.id=t.\"categoryId\" where fp.\"createdAt\" >= '2024-12-31 16:00' and fp.\"createdAt\" + interval '8 hour' < '$END'" | gzip -1 > forum.csv.gz; } & P5=$!
{ q "select id user_id, \"wikidotId\" wid, \"displayName\" name, (\"firstActivityAt\" + interval '8 hour') first_local, \"firstActivityType\" first_type, (\"lastActivityAt\" + interval '8 hour') last_local from \"User\"" | gzip -1 > users.csv.gz; } & P6=$!
{ q "with v as (select \"userId\" uid, min(timestamp) t from \"Vote\" where \"userId\" is not null group by 1),
r as (select \"userId\" uid, min(timestamp) t from \"Revision\" where \"userId\" is not null group by 1),
f as (select u.id uid, min(fp.\"createdAt\") t from \"ForumPost\" fp join \"User\" u on u.\"wikidotId\"=fp.\"createdByWikidotId\" where fp.\"createdByType\"='user' and not fp.\"isDeleted\" and fp.\"createdAt\" is not null group by 1)
select u.id user_id, v.t + interval '8 hour' v0, r.t + interval '8 hour' r0, f.t + interval '8 hour' f0 from \"User\" u left join v on v.uid=u.id left join r on r.uid=u.id left join f on f.uid=u.id
where v.t is not null or r.t is not null or f.t is not null" | gzip -1 > users_first.csv.gz; } & P7=$!
{ q "select pv.\"pageId\" src_page_id, pr.\"linkType\" lt, pr.\"targetPath\" target, pr.occurrence occ from \"PageReference\" pr join \"PageVersion\" pv on pv.id=pr.\"pageVersionId\" where pv.\"validTo\" is null" | gzip -1 > refs_cur.csv.gz; } & P8=$!
{ q "select pv.\"pageId\" page_id, extract(year from p.\"firstPublishedAt\" + interval '8 hour')::int y, regexp_replace(coalesce(pv.\"textContent\",''), '[^一-鿿]+', ' ', 'g') han
from \"PageVersion\" pv join \"Page\" p on p.id=pv.\"pageId\" where pv.\"validTo\" is null and not pv.\"isDeleted\" and pv.tags @> array['原创'] and pv.tags && array['scp','故事','goi格式','wanderers','文章']
 and p.\"firstPublishedAt\" >= '2020-12-31 16:00' and p.\"firstPublishedAt\" + interval '8 hour' < '$END'" | gzip -1 > orig_text.csv.gz; } & P9=$!
# 关键词分析用的原文：2021 年起的原创（作对照）+ 今年的翻译；2021 年起的评论
{ q "select pv.\"pageId\" page_id, extract(year from p.\"firstPublishedAt\" + interval '8 hour')::int y, (pv.tags @> array['原创'])::int orig, left(pv.\"textContent\", 500000) txt
from \"PageVersion\" pv join \"Page\" p on p.id=pv.\"pageId\" where pv.\"validTo\" is null and not pv.\"isDeleted\" and coalesce(pv.\"textContent\",'')<>'' and pv.tags && array['scp','故事','goi格式','wanderers','艺术作品','文章']
 and p.\"firstPublishedAt\" >= '2020-12-31 16:00' and p.\"firstPublishedAt\" + interval '8 hour' < '$END' and (pv.tags @> array['原创'] or p.\"firstPublishedAt\" >= '2025-12-31 16:00')" | gzip -1 > works_text.csv.gz; } & P10=$!
{ q "select fp.id post_id, fp.\"createdByWikidotId\" author_wid, (fp.\"createdAt\" + interval '8 hour') ts_local, t.\"pageId\" thread_page_id, fp.\"textHtml\" html
from \"ForumPost\" fp join \"ForumThread\" t on t.id=fp.\"threadId\" where not fp.\"isDeleted\" and fp.\"createdByType\"='user' and fp.\"createdAt\" >= '2020-12-31 16:00' and fp.\"createdAt\" + interval '8 hour' < '$END'" | gzip -1 > posts_text.csv.gz; } & P11=$!
# 今年有人投过票、又不在 works_text 里的在站页面（旧译作、2020 年及以前的原创），给“阅读关键词”用
{ q "select pv.\"pageId\" page_id, extract(year from p.\"firstPublishedAt\" + interval '8 hour')::int y, (pv.tags @> array['原创'])::int orig, left(pv.\"textContent\", 500000) txt
from \"PageVersion\" pv join \"Page\" p on p.id=pv.\"pageId\" where pv.\"validTo\" is null and not pv.\"isDeleted\" and coalesce(pv.\"textContent\",'')<>'' and pv.tags && array['scp','故事','goi格式','wanderers','艺术作品','文章']
 and pv.\"pageId\" in (select p2.\"pageId\" from \"Vote\" v join \"PageVersion\" p2 on p2.id=v.\"pageVersionId\" where v.timestamp >= '2026-01-01' and v.timestamp < '$END' and v.direction <> 0)
 and (p.\"firstPublishedAt\" >= '2020-12-31 16:00' and p.\"firstPublishedAt\" + interval '8 hour' < '$END' and (pv.tags @> array['原创'] or p.\"firstPublishedAt\" >= '2025-12-31 16:00')) is not true" | gzip -1 > read_text.csv.gz; } & P12=$!
# 今年以前最后一次投票 / 编辑 / 发帖（全历史），用来算“隔了多久回来”
{ q "select uid user_id, max(t) + interval '8 hour' last_local from (
 select \"userId\" uid, timestamp t from \"Vote\" where \"userId\" is not null and timestamp < '2025-12-31 16:00'
 union all select \"userId\", timestamp from \"Revision\" where \"userId\" is not null and timestamp < '2025-12-31 16:00'
 union all select u.id, fp.\"createdAt\" from \"ForumPost\" fp join \"User\" u on u.\"wikidotId\"=fp.\"createdByWikidotId\" where fp.\"createdByType\"='user' and not fp.\"isDeleted\" and fp.\"createdAt\" < '2025-12-31 16:00') a group by 1" | gzip -1 > users_last.csv.gz; } & P13=$!
# 今年发布作品的配图：freq 是全站有多少页面用过这张图（主题素材会很多），pos 是文件名在源代码里第一次出现的位置
{ q "with t as (select p.id page_id, v.source src, i.id img, i.\"imageAssetId\" asset, i.\"normalizedUrl\" url from \"Page\" p join \"PageVersion\" v on v.\"pageId\"=p.id and v.\"validTo\" is null join \"PageVersionImage\" i on i.\"pageVersionId\"=v.id
 where i.status='RESOLVED' and not p.\"isDeleted\" and p.\"firstPublishedAt\" >= '2025-12-31 16:00' and p.\"firstPublishedAt\" + interval '8 hour' < '$END'),
fr as (select i.\"imageAssetId\" asset, count(distinct v.\"pageId\") n from \"PageVersionImage\" i join \"PageVersion\" v on v.id=i.\"pageVersionId\" and v.\"validTo\" is null where i.\"imageAssetId\" in (select asset from t) group by 1)
select t.page_id, t.img, t.asset, a.width w, a.height h, a.\"mimeType\" mime, a.\"storagePath\" path, fr.n freq, strpos(lower(t.src), lower(regexp_replace(t.url, '^.*/', ''))) pos, left(t.url,240) url
from t join \"ImageAsset\" a on a.id=t.asset and a.status='READY' join fr on fr.asset=t.asset" | gzip -1 > images.csv.gz; } & P14=$!
# SCP 编号页的副标题（列表页上编号后面的名字）
{ q "select p.\"wikidotId\" wid, v.\"alternateTitle\" alt from \"PageVersion\" v join \"Page\" p on p.id=v.\"pageId\" where v.\"validTo\" is null and not v.\"isDeleted\" and coalesce(v.\"alternateTitle\",'')<>''" | gzip -1 > alt_titles.csv.gz; } & P15=$!
for p in $P1 $P3 $P4 $P5 $P6 $P7 $P8 $P9 $P10 $P11 $P12 $P13 $P14 $P15; do wait $p; done
ls -la; echo EXPORT_DONE
