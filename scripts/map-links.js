/*!
 * youbian-beijing / scripts/map-links.js
 * 三平台地图链接生成与坐标校验（高德默认 · 百度备选 · 腾讯备选）
 *
 * 约定：
 *  - 输入坐标一律为 GCJ-02（高德/腾讯体系）；百度链接自动转换为 BD-09 并带 coord_type=bd09ll。
 *  - 坐标分级：城区用城区坐标，景点用景区入口坐标，店铺/购物点用门店坐标；不得用城市坐标代替景点/店铺定位。
 *  - 校验：缺省、null、NaN、0,0、超出北京市范围（约东经 115.2–117.6、北纬 39.4–41.1）一律判为无效并抛错/标记。
 *  - 手机端优先唤起 App（callnative=1 / uri 协议），失败降级网页版（uri.amap.com、api.map.baidu.com、apis.map.qq.com 均自适应）。
 *  - 新窗口打开请使用 link.target="_blank" 并同时设置 rel="noopener noreferrer"。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BeijingMapLinks = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SRC = "beijing-travel-skill";
  var REFERER = "beijing-travel";
  // 北京市外接框（GCJ-02 近似，含全部 16 区）：西 115.2、东 117.6、南 39.4、北 41.1
  var BEIJING_BBOX = { minLon: 115.2, maxLon: 117.6, minLat: 39.4, maxLat: 41.1 };

  function isNum(n) { return typeof n === "number" && isFinite(n); }

  /** 校验单个点位；返回 {ok, errors[], point}，不抛错 */
  function checkPoint(p) {
    var errors = [];
    if (!p || typeof p !== "object") {
      return { ok: false, errors: ["点位为空或缺省"], point: p || null };
    }
    // 入参支持 {lon, lat, name} / {lng, lat, name} 对象，或 [lon, lat, name] 数组
    var lon = Number(p.lon != null ? p.lon : p.lng != null ? p.lng : p[0]);
    var lat = Number(p.lat != null ? p.lat : p[1]);
    if (!isNum(lon) || !isNum(lat)) errors.push("缺省坐标或非数字");
    else {
      if (lon === 0 && lat === 0) errors.push("坐标为 0,0（缺省坐标）");
      if (lon < BEIJING_BBOX.minLon || lon > BEIJING_BBOX.maxLon || lat < BEIJING_BBOX.minLat || lat > BEIJING_BBOX.maxLat) {
        errors.push("坐标超出北京市范围（" + lon + "," + lat + "）");
      }
    }
    var nm = p.name != null ? p.name : (p[2] != null ? p[2] : "");
    if (!nm || !String(nm).trim()) errors.push("缺少点位名称 name");
    var gp = mapGcj02ToBd09(lon, lat);
    return { ok: errors.length === 0, errors: errors, point: { lon: lon, lat: lat, name: String(nm || ""), bdLon: gp[0], bdLat: gp[1] } };
  }

  /** 校验失败即抛错 */
  function validatePoint(p) {
    var r = checkPoint(p);
    if (!r.ok) throw new Error("点位校验失败：" + r.errors.join("；"));
    return true;
  }

  /** GCJ-02 → BD-09（高德/腾讯 → 百度） */
  function mapGcj02ToBd09(lon, lat) {
    var x = lon, y = lat;
    var z = Math.sqrt(x * x + y * y) + 0.00002 * Math.sin(y * Math.PI * 3000.0 / 180.0);
    var theta = Math.atan2(y, x) + 0.000003 * Math.cos(x * Math.PI * 3000.0 / 180.0);
    return [+(z * Math.cos(theta) + 0.0065).toFixed(6), +(z * Math.sin(theta) + 0.006).toFixed(6)];
  }

  /** BD-09 → GCJ-02（百度 → 高德/腾讯，用于核对） */
  function mapBd09ToGcj02(lon, lat) {
    var x = lon - 0.0065, y = lat - 0.006;
    var z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * Math.PI * 3000.0 / 180.0);
    var theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * Math.PI * 3000.0 / 180.0);
    return [+(z * Math.cos(theta)).toFixed(6), +(z * Math.sin(theta)).toFixed(6)];
  }

  function enc(s) { return encodeURIComponent(String(s == null ? "" : s)); }

  // 北京市全部辖区统一用 region=北京（腾讯地图搜索参数）
  function regionOf(p) {
    return "北京";
  }

  /** 单点定位链接 */
  function pointLink(point, platform) {
    validatePoint(point);
    var c = checkPoint(point).point;
    var name = c.name;
    if (platform === "baidu") {
      // 百度：location=lat,lng，coord_type=bd09ll 指定 BD-09，避免偏移
      return "https://api.map.baidu.com/marker?location=" + c.bdLat + "," + c.bdLon +
        "&title=" + enc(name) + "&content=" + enc(name) +
        "&output=html&coord_type=bd09ll&src=" + SRC;
    }
    if (platform === "qq" || platform === "tencent") {
      // 腾讯：coord:lat,lng（GCJ-02）；手机端唤起腾讯地图 App，失败降级网页
      return "https://apis.map.qq.com/uri/v1/marker?marker=" +
        "coord:" + c.lat + "," + c.lon + ";title:" + enc(name) + ";addr:" + enc(name) +
        "&referer=" + REFERER;
    }
    // 默认高德：position=lon,lat（GCJ-02）；callnative=1 优先唤端，失败降级网页
    return "https://uri.amap.com/marker?position=" + c.lon + "," + c.lat +
      "&name=" + enc(name) + "&src=" + SRC + "&coordinate=gaode&callnative=1";
  }

  /** 点到点导航（默认驾车） */
  function routeLink(from, to, platform, mode) {
    validatePoint(from); validatePoint(to);
    var a = checkPoint(from).point, b = checkPoint(to).point;
    var m = mode || "drive";
    if (platform === "baidu") {
      return "https://api.map.baidu.com/direction?origin=" + a.bdLat + "," + a.bdLon +
        "&destination=" + b.bdLat + "," + b.bdLon +
        "&mode=driving&region=" + enc("北京") +
        "&coord_type=bd09ll&output=html&src=" + SRC;
    }
    if (platform === "qq" || platform === "tencent") {
      return "https://apis.map.qq.com/uri/v1/routeplan?type=drive" +
        "&from=" + enc(a.name) + "&fromcoord=" + a.lat + "," + a.lon +
        "&to=" + enc(b.name) + "&tocoord=" + b.lat + "," + b.lon +
        "&policy=1&referer=" + REFERER;
    }
    return "https://uri.amap.com/navigation?from=" + a.lon + "," + a.lat + "," + enc(a.name) +
      "&to=" + b.lon + "," + b.lat + "," + enc(b.name) +
      "&mode=" + (m === "walk" ? "walk" : m === "transit" ? "bus" : "car") +
      "&policy=1&src=" + SRC + "&coordinate=gaode&callnative=1";
  }

  /**
   * 多点串联路线
   * 高德支持 via（途经点）；百度支持 waypoints；腾讯 routeplan 仅起终点，逐段给出链接。
   */
  function multiStopLink(points, platform) {
    if (!Array.isArray(points) || points.length < 2) throw new Error("多点路线至少需要 2 个点位");
    points.forEach(validatePoint);
    var pts = points.map(function (p) { return checkPoint(p).point; });
    var first = pts[0], last = pts[pts.length - 1], mid = pts.slice(1, -1);
    if (platform === "baidu") {
      var wp = mid.map(function (p) { return p.bdLat + "," + p.bdLon; }).join("|");
      return "https://api.map.baidu.com/direction?origin=" + first.bdLat + "," + first.bdLon +
        "&destination=" + last.bdLat + "," + last.bdLon +
        (wp ? "&waypoints=" + wp : "") +
        "&mode=driving&region=" + enc("北京") +
        "&coord_type=bd09ll&output=html&src=" + SRC;
    }
    if (platform === "qq" || platform === "tencent") {
      var legs = [];
      for (var i = 0; i < pts.length - 1; i++) legs.push(routeLink(pts[i], pts[i + 1], "qq"));
      return { legs: legs, note: "腾讯地图 uri/v1 仅支持起终点，多点为逐段链接" };
    }
    var via = mid.map(function (p) { return p.lon + "," + p.lat; }).join(";");
    return "https://uri.amap.com/navigation?from=" + first.lon + "," + first.lat + "," + enc(first.name) +
      "&to=" + last.lon + "," + last.lat + "," + enc(last.name) +
      (via ? "&via=" + via : "") +
      "&mode=car&policy=1&src=" + SRC + "&coordinate=gaode&callnative=1";
  }

  /** 一次生成三平台链接（默认高德在前）；返回 {amap, baidu, qq, order} */
  function buildAll(point) {
    return {
      amap: pointLink(point, "amap"),
      baidu: pointLink(point, "baidu"),
      qq: pointLink(point, "qq"),
      order: ["amap", "baidu", "qq"],
    };
  }

  /** 生成安全的新窗口属性（配合 target="_blank"） */
  function anchorAttrs(url) {
    return { href: url, target: "_blank", rel: "noopener noreferrer" };
  }

  return {
    SRC: SRC, REFERER: REFERER, BEIJING_BBOX: BEIJING_BBOX,
    checkPoint: checkPoint, validatePoint: validatePoint, regionOf: regionOf,
    gcj02ToBd09: mapGcj02ToBd09, bd09ToGcj02: mapBd09ToGcj02,
    pointLink: pointLink, routeLink: routeLink, multiStopLink: multiStopLink,
    buildAll: buildAll, anchorAttrs: anchorAttrs,
  };
});
