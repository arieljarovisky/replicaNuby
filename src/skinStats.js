// Diseño nuevo contra actual ("Mitad y mitad"): personas que vieron cada versión y cuántas agregaron algo al carrito después
const { query } = require('./db');

async function skinStats(storeId, from, to) {
  const rows = (await query(`WITH f AS (
      SELECT meta->>'skin' AS skin, meta->>'arm' AS arm, visitor, min(created_at) AS t FROM events
      WHERE store_id=$1 AND type='skin_view' AND visitor IS NOT NULL AND created_at BETWEEN $2 AND $3
      GROUP BY 1,2,3)
    SELECT f.skin, f.arm, count(*)::int AS people,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM events a WHERE a.store_id=$1 AND a.type='add_to_cart'
              AND a.visitor=f.visitor AND a.created_at > f.t AND a.created_at <= $3))::int AS added
    FROM f WHERE f.arm IN ('old','new') GROUP BY 1,2`, [storeId, from, to])).rows;
  const out = {};
  rows.forEach((r) => {
    const s = out[r.skin] = out[r.skin] || { old: { people: 0, added: 0, rate: 0 }, new: { people: 0, added: 0, rate: 0 } };
    s[r.arm] = { people: r.people, added: r.added, rate: r.people ? r.added / r.people : 0 };
  });
  return out;
}
module.exports = { skinStats };
