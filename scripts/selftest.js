/*! 回归自测：node scripts/selftest.js
 * 覆盖：正常点、lng 别名、缺字段、越界、0,0、数组入参 [lon, lat, name]、点到点、多点串联。 */
var B = require("./map-links.js");
var fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log("FAIL: " + msg); } }

// 1) 正常对象
var g = { lon: 116.3972, lat: 39.9163, name: "故宫博物院" };
var r1 = B.checkPoint(g);
ok(r1.ok && r1.point.lon === 116.3972 && r1.point.lat === 39.9163, "正常点坐标解析");
var l1 = B.buildAll(g);
ok(/position=116\.3972,39\.9163/.test(l1.amap), "高德 position=lon,lat");
ok(/location=39\.9\d+,116\.4\d+/.test(l1.baidu), "百度 location=lat,lng（BD-09）");
ok(/coord:39\.9163,116\.3972;title:/.test(l1.qq), "腾讯 coord:lat,lng");
ok(l1.order.join(",") === "amap,baidu,qq", "平台顺序 高德→百度→腾讯");

// 2) lng 别名
var r2 = B.checkPoint({ lng: 116.3972, lat: 39.9163, name: "故宫" });
ok(r2.ok && r2.point.lon === 116.3972 && r2.point.lat === 39.9163, "lng 别名解析");

// 3) 缺 lat 只有 lng：不得把经度当纬度
var r3 = B.checkPoint({ lng: 116.3972, name: "缺纬度" });
ok(!r3.ok && r3.errors.join().indexOf("非数字") >= 0 && r3.errors.join().indexOf("超出") < 0, "缺 lat 报缺省而非越界：" + r3.errors.join("/"));

// 4) 数组入参 [lon, lat, name]
var r4 = B.checkPoint([116.3972, 39.9163, "故宫"]);
ok(r4.ok && r4.point.name === "故宫" && r4.point.lat === 39.9163, "数组入参坐标与名称");
var l4 = B.pointLink([116.3972, 39.9163, "故宫"], "amap");
ok(l4.indexOf(encodeURIComponent("故宫")) >= 0 && /position=116\.3972,39\.9163/.test(l4), "数组入参生成链接");

// 5) 数组缺名称
var r5 = B.checkPoint([116.3972, 39.9163]);
ok(!r5.ok && r5.errors.join().indexOf("缺少点位名称") >= 0, "数组缺名报错");

// 6) 越界（台北）
var r6 = B.checkPoint({ lon: 121.5, lat: 25.0, name: "越界" });
ok(!r6.ok && r6.errors.join().indexOf("超出北京市范围") >= 0, "越界报错");

// 7) 0,0 与空值
ok(!B.checkPoint({ lon: 0, lat: 0, name: "零" }).ok, "0,0 判无效");
ok(!B.checkPoint(null).ok, "空点判无效");
ok(!B.checkPoint({ lon: "abc", lat: 39.9, name: "x" }).ok, "非数字判无效");

// 8) 点到点 / 多点串联
var b = { lon: 116.0160, lat: 40.3570, name: "八达岭长城" };
var rr = B.routeLink(g, b, "amap");
ok(/from=116\.3972,39\.9163/.test(rr) && /to=116\.016,40\.357/.test(rr), "高德点到点");
ok(/waypoints=/.test(B.multiStopLink([g, { lon: 116.2730, lat: 39.9990, name: "颐和园" }, b], "baidu")), "百度途经点");
ok(B.multiStopLink([g, b], "qq").legs.length === 1, "腾讯逐段链接");

console.log("selftest: pass " + pass + ", fail " + fail);
process.exit(fail ? 1 : 0);
