import 'dart:math';
import 'dart:ui';

import '../../core/models.dart';
import 'zones.dart';

/// The strengths matrix of one zone: the same layout as the site (web/src/features/galaxy/matrix.ts),
/// in the map coordinates of the phone (0 to 1 on both axes, y down).
///
/// Left to right is ball progression (progressive passes and carries combined), bottom to top is
/// the statistic that defines the archetype. Both axes are percentiles inside the zone.

/// Half width of the matrix, in map units.
const matrixSide = 0.15;

/// French names of the figures, as on the site.
const figureLabels = {
  'goalsP90': 'Buts',
  'assistsP90': 'Passes décisives',
  'xgP90': 'xG',
  'progPassesP90': 'Passes progressives',
  'progCarriesP90': 'Conduites progressives',
  'tacklesP90': 'Tacles',
  'interceptionsP90': 'Interceptions',
  'dribblesP90': 'Dribbles réussis',
};

const _progression = {'progPassesP90', 'progCarriesP90'};
const _leaders = 3;

/// Half height: taller on phones so the group fills the map instead of floating in a square.
final double matrixSideY = matrixSide * 1.42;

class MatrixStar {
  const MatrixStar({required this.star, required this.pos, required this.progPct, required this.sigPct, required this.sigKey, required this.score});

  final Star star;

  /// Where the star sits inside the matrix, in map coordinates.
  final Offset pos;

  /// Ball progression percentile inside the zone, 0 = stays back, 1 = drives the ball forward.
  final double progPct;

  /// Percentile of the zone's signature statistic inside the zone.
  final double sigPct;
  final String sigKey;

  /// Mean of the two axis percentiles: decides the leaders.
  final double score;
}

class MatrixLeader {
  const MatrixLeader({required this.star, required this.pct, required this.pos});

  final MatrixStar star;
  final double pct;

  /// World position of the name pill, de-collided against the other leaders.
  final Offset pos;
}

class ZoneMatrix {
  const ZoneMatrix({required this.zone, required this.stars, required this.leaders, required this.leaderIds});

  final Zone zone;
  final Map<int, MatrixStar> stars;
  final List<MatrixLeader> leaders;
  final Set<int> leaderIds;

  static const xLabel = 'Progression du ballon';
  String get yLabel => figureLabels[zone.signature] ?? zone.signature;

  bool has(int playerId) => stars.containsKey(playerId);

  /// The six sides and middle lines of the matrix, in map coordinates: [from, to, strong].
  List<(Offset, Offset, bool)> get grid {
    final cx = zone.cx, cy = zone.cy, sx = matrixSide, sy = matrixSideY;
    return [
      (Offset(cx - sx, cy), Offset(cx + sx, cy), true),
      (Offset(cx, cy - sy), Offset(cx, cy + sy), true),
      (Offset(cx - sx, cy - sy), Offset(cx + sx, cy - sy), false),
      (Offset(cx - sx, cy + sy), Offset(cx + sx, cy + sy), false),
      (Offset(cx - sx, cy - sy), Offset(cx - sx, cy + sy), false),
      (Offset(cx + sx, cy - sy), Offset(cx + sx, cy + sy), false),
    ];
  }
}

/// Deterministic jitter in -0.5..0.5, the same hash as the site so both maps scatter alike.
double _jitter(int id, int salt) {
  var h = (id ^ (salt * 0x9e3779b1)) & 0xFFFFFFFF;
  h = (h * 0x85ebca6b) & 0xFFFFFFFF;
  h ^= h >>> 13;
  h = (h * 0xc2b2ae35) & 0xFFFFFFFF;
  h ^= h >>> 16;
  return ((h & 0xFFFFFFFF) % 1000) / 999 - 0.5;
}

/// Midrank percentile inside the zone, 0 for the lowest and 1 for the highest; nulls are left out.
Map<int, double> _percentiles(List<Star> members, int key) {
  final entries = [
    for (final s in members)
      if (s.figures[key] != null) (id: s.player.id, value: s.figures[key]!),
  ]..sort((a, b) => a.value.compareTo(b.value));
  final out = <int, double>{};
  final n = entries.length;
  var start = 0;
  while (start < n) {
    var end = start;
    while (end + 1 < n && entries[end + 1].value == entries[start].value) {
      end++;
    }
    final share = n > 1 ? (start + (end - start) / 2) / (n - 1) : 0.5;
    for (var i = start; i <= end; i++) {
      out[entries[i].id] = share;
    }
    start = end + 1;
  }
  return out;
}

/// Rearranges the stars of one zone into a strengths matrix, like [buildMatrix] on the site.
ZoneMatrix buildMatrix(Zone zone, List<Star> members) {
  final keys = Star.figureKeys;
  final pctByKey = [for (var i = 0; i < keys.length; i++) _percentiles(members, i)];
  final sigIndex = keys.indexOf(zone.signature);
  final progIndexes = [for (var i = 0; i < keys.length; i++) if (_progression.contains(keys[i])) i];

  // the site's world units become map units: 1.68 of world is matrixSide here
  const worldSide = 1.68, worldSideY = 1.68 * 1.42;
  final sx = matrixSide / worldSide, sy = matrixSideY / worldSideY;

  final stars = <int, MatrixStar>{};
  for (final star in members) {
    final id = star.player.id;
    double? pct(int i) => pctByKey[i][id];
    final known = [for (final i in progIndexes) pct(i)].whereType<double>();
    final progPct = known.isEmpty ? 0.5 : known.reduce((a, b) => a + b) / known.length;
    final sigPct = sigIndex < 0 ? 0.5 : pct(sigIndex) ?? 0.5;
    // percentiles 0..1 become offsets -0.82..+0.82 of the half side, so stars keep a margin
    final x = zone.cx + (progPct * 1.64 - 0.82) * matrixSide + _jitter(id, 1) * 0.05 * sx;
    final y = zone.cy - (sigPct * 1.64 - 0.82) * matrixSideY + _jitter(id, 2) * 0.05 * sy;
    stars[id] = MatrixStar(
      star: star,
      pos: Offset(min(1.0, max(0.0, x)), min(1.0, max(0.0, y))),
      progPct: progPct, sigPct: sigPct, sigKey: zone.signature, score: (progPct + sigPct) / 2,
    );
  }

  final top = stars.values.toList()
    ..sort((a, b) {
      final byScore = b.score.compareTo(a.score);
      return byScore != 0 ? byScore : a.star.player.name.toLowerCase().compareTo(b.star.player.name.toLowerCase());
    });
  final leaders = <MatrixLeader>[];
  final placed = <Offset>[];
  for (final star in top.take(_leaders)) {
    final anchor = _leaderAnchor(star, placed, zone);
    placed.add(anchor);
    leaders.add(MatrixLeader(star: star, pct: star.score, pos: anchor));
  }
  return ZoneMatrix(zone: zone, stars: stars, leaders: leaders, leaderIds: {for (final l in leaders) l.star.star.player.id});
}

/// Approximate pill footprint in map units, scaled from the site's 0.85 x 0.24 world units.
final double _labelW = 0.85 * matrixSide / 1.68;
final double _labelH = 0.24 * matrixSideY / (1.68 * 1.42);

/// Candidate offsets tried in order: stay on the star, then hop away vertically, then sideways.
const _anchorSteps = [
  (0.0, 0.0), (0.0, -0.34), (0.0, 0.34), (-0.6, 0.0), (0.6, 0.0),
  (0.0, -0.68), (0.0, 0.68), (-1.1, 0.0), (1.1, 0.0), (0.0, -1.05), (0.0, 1.05),
];

Offset _leaderAnchor(MatrixStar star, List<Offset> placed, Zone zone) {
  const worldSide = 1.68, worldSideY = 1.68 * 1.42;
  final sx = matrixSide / worldSide, sy = matrixSideY / worldSideY;
  final minX = zone.cx - matrixSide + 0.15 * sx, maxX = zone.cx + matrixSide - 0.15 * sx;
  final minY = zone.cy - matrixSideY + 0.15 * sy, maxY = zone.cy + matrixSideY - 0.15 * sy;
  for (final (dx, dy) in _anchorSteps) {
    final x = min(maxX, max(minX, star.pos.dx + dx * sx));
    final y = min(maxY, max(minY, star.pos.dy + dy * sy));
    final free = placed.every((p) => (p.dx - x).abs() >= _labelW || (p.dy - y).abs() >= _labelH);
    if (free) return Offset(x, y);
  }
  return star.pos;
}
