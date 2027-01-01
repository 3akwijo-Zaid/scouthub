import 'dart:math';

import '../../core/models.dart';

/// A named part of the map.
class Zone {
  const Zone({required this.id, required this.name, required this.position, required this.middle, required this.signature, required this.cx, required this.cy});

  final int id;
  final String name;
  final String? position;

  /// The statistic that most defines the archetype: the vertical axis of its matrix.
  final String signature;

  /// Centre of the group, in map coordinates between 0 and 1.
  final double cx, cy;

  /// The player at the centre of the group carries its name.
  final Star middle;
}

/// The map, its coordinates brought between 0 and 1.
class Sky {
  const Sky({required this.stars, required this.zones});

  factory Sky.fromJson(Json j) {
    final raw = [for (final p in j['players'] as List) Star.fromJson(p as Json)];
    if (raw.isEmpty) return const Sky(stars: [], zones: []);
    // a few lonely stars far away must not shrink all the others
    double edge(Iterable<double> values, double part) => (values.toList()..sort())[((raw.length - 1) * part).round()];
    final xs = raw.map((s) => s.x), ys = raw.map((s) => s.y);
    final left = edge(xs, 0.005), right = edge(xs, 0.995), top = edge(ys, 0.005), bottom = edge(ys, 0.995);
    double at(double v, double from, double to) => to <= from ? 0.5 : ((v - from) / (to - from)).clamp(-0.03, 1.03);
    final stars = [for (final s in raw) Star(player: s.player, x: at(s.x, left, right), y: 1 - at(s.y, top, bottom), zone: s.zone, figures: s.figures)];
    return Sky(stars: stars, zones: _zones(stars, [for (final c in j['clusters'] as List? ?? const []) (id: ((c as Json)['id'] as num).toInt(), position: c['dominantPosition'] as String?)]));
  }

  final List<Star> stars;
  final List<Zone> zones;

  /// The closest on the map, whoever they are.
  List<Star> neighbours(Star star, [int count = 6]) {
    double far(Star s) => _far(s, star.x, star.y);
    final others = [for (final s in stars) if (s != star) s]..sort((a, b) => far(a).compareTo(far(b)));
    return others.take(count).toList();
  }
}

/// Squared: only used to compare.
double _far(Star s, double x, double y) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);

/// What a group is known for, from its averages in standard deviations: the same names as the site (web/src/features/galaxy/format.ts).
String? _style(double Function(String key) m, String? position) {
  bool allSmall() => Star.figureKeys.every((k) => m(k).abs() < 0.8);
  return switch (true) {
    _ when m('goalsP90') >= 1.2 && m('xgP90') >= 1.2 => 'Finisseurs',
    _ when m('assistsP90') >= 1.5 && m('dribblesP90') >= 1 && m('progCarriesP90') >= 1 => 'Créateurs dribbleurs',
    _ when m('tacklesP90') >= 0.6 && m('interceptionsP90') >= 0.5 && m('progPassesP90') >= 0.75 => 'Sentinelles',
    _ when m('assistsP90') >= 1 && m('progPassesP90') >= 0.75 => 'Meneurs de jeu',
    _ when m('tacklesP90') >= 1 => 'Récupérateurs',
    _ when m('tacklesP90') >= 0.5 && m('interceptionsP90') >= 0.5 => 'Stoppeurs',
    _ when m('progPassesP90') >= 0.75 => 'Relanceurs',
    _ when m('progCarriesP90') >= 1 => 'Porteurs de balle',
    _ when m('xgP90') >= 0.5 && m('interceptionsP90') <= -0.8 => 'Attaquants mobiles',
    _ when m('progPassesP90') <= -0.6 && m('progCarriesP90') <= -0.8 => 'Gardiens de surface',
    _ when m('tacklesP90') <= -0.3 && m('dribblesP90') <= -0.6 => 'Défenseurs positionnels',
    _ when position == 'Defender' && m('tacklesP90') <= 0.2 && m('interceptionsP90') <= 0 && m('progPassesP90') <= -0.3 => 'Verrous',
    _ when position == 'Midfield' && allSmall() => 'Équilibristes',
    _ => null,
  };
}

List<Zone> _zones(List<Star> stars, List<({int id, String? position})> groups) {
  double mean(Iterable<double> v) => v.fold(0.0, (a, b) => a + b) / max(1, v.length);
  final all = [
    for (var i = 0; i < Star.figureKeys.length; i++)
      () {
        final values = [for (final s in stars) s.figures[i]].whereType<double>();
        final middle = values.isEmpty ? 0.0 : mean(values), spread = values.isEmpty ? 1.0 : sqrt(mean(values.map((v) => pow(v - middle, 2).toDouble())));
        return (mean: middle, spread: spread == 0 ? 1.0 : spread);
      }(),
  ];
  const progression = {'progPassesP90', 'progCarriesP90'};
  const byMetric = {
    'goalsP90': 'Buteurs',
    'assistsP90': 'Créateurs',
    'xgP90': 'Renards des surfaces',
    'progPassesP90': 'Relanceurs',
    'progCarriesP90': 'Porteurs de balle',
    'tacklesP90': 'Récupérateurs',
    'interceptionsP90': 'Intercepteurs',
    'dribblesP90': 'Dribbleurs',
  };
  const byMetricDef = {
    'goalsP90': 'Arrières buteurs',
    'assistsP90': 'Arrières créateurs',
    'xgP90': 'Arrières offensifs',
    'progPassesP90': 'Relanceurs arrière',
    'progCarriesP90': 'Porteurs depuis l’arrière',
    'tacklesP90': 'Stoppeurs',
    'interceptionsP90': 'Anticipateurs',
    'dribblesP90': 'Arrières dribbleurs',
  };

  final used = <String>{};
  final zones = <Zone>[];
  for (final g in groups) {
    final members = [for (final s in stars) if (s.zone == g.id) s];
    if (members.isEmpty) continue;
    // a missing figure counts as the average, like on the site
    double z(Star s, int i) { final v = s.figures[i]; return v == null ? 0.0 : (v - all[i].mean) / all[i].spread; }
    final averages = {for (final (i, key) in Star.figureKeys.indexed) key: mean(members.map((s) => z(s, i)))};

    final ranked = [for (final (i, key) in Star.figureKeys.indexed) (i, key)]
      ..sort((a, b) => averages[b.$2]!.compareTo(averages[a.$2]!) != 0 ? averages[b.$2]!.compareTo(averages[a.$2]!) : a.$1.compareTo(b.$1));
    final signature = ranked.map((r) => r.$2).firstWhere((k) => !progression.contains(k), orElse: () => ranked.first.$2);

    String pick(String key) => (g.position == 'Defender' ? byMetricDef[key] : byMetric[key]) ?? byMetric[key] ?? 'Groupe ${g.id + 1}';
    final styleName = _style((key) => averages[key]!, g.position);
    final candidates = <String>[
      if (styleName != null) styleName,
      pick(signature),
      ...ranked.map((r) => pick(r.$2)),
    ];

    var name = 'Groupe ${g.id + 1}';
    for (final cand in candidates) {
      if (!used.contains(cand)) { name = cand; break; }
    }
    if (used.contains(name)) {
      for (final cand in candidates) {
        final alt = '$cand ${g.id + 1}';
        if (!used.contains(alt)) { name = alt; break; }
      }
    }
    used.add(name);

    double median(List<double> v) => (v..sort())[v.length ~/ 2];
    final x = median([for (final s in members) s.x]), y = median([for (final s in members) s.y]);
    final middle = members.reduce((a, b) => _far(a, x, y) <= _far(b, x, y) ? a : b);
    zones.add(Zone(id: g.id, name: name, position: g.position, signature: signature, cx: x, cy: y, middle: middle));
  }
  return zones;
}

/// "Mbappé" → "mbappe": nobody types accents to find a player.
String plain(String text) {
  const from = 'àáâãäåçèéêëìíîïñòóôõöøùúûüýÿžšćčđğışłńęąřůě', to = 'aaaaaaceeeeiiiinoooooouuuuyyzsccdgislnearue';
  final out = StringBuffer();
  for (final c in text.toLowerCase().trim().split('')) {
    final i = from.indexOf(c);
    out.write(i < 0 ? c : to[i]);
  }
  return out.toString();
}
