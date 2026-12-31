import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import 'zones.dart';

/// The same lights as the site: amber in front, green in the middle, blue behind.
const _lights = {'Attack': Color(0xFFFFB84D), 'Midfield': Color(0xFF35E07F), 'Defender': Color(0xFF6F9DFF)};
const _lines = [('Attack', 'Attaque'), ('Midfield', 'Milieu'), ('Defender', 'Défense')];

/// Every player is a star; two neighbours do the same things on the pitch. Two fingers to travel, one to choose.
class GalaxyPage extends StatelessWidget {
  const GalaxyPage({super.key, this.player});

  /// Where to land.
  final int? player;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Loader<Sky>(
      load: () async => Sky.fromJson(await Services.of(context).api.kept<Json>('/galaxy')),
      builder: (context, sky, _) => sky.stars.isEmpty
          ? const Empty(title: 'Le ciel est vide', text: 'La Player Galaxy n’a pas encore de joueurs.')
          : GalaxyMap(sky: sky, start: player),
    ),
  );
}

class GalaxyMap extends StatefulWidget {
  const GalaxyMap({super.key, required this.sky, this.start});

  final Sky sky;
  final int? start;

  @override
  State<GalaxyMap> createState() => _GalaxyMapState();
}

class _GalaxyMapState extends State<GalaxyMap> with SingleTickerProviderStateMixin {
  static const _deepest = 14.0;

  final _view = TransformationController();
  late final _travel = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..addListener(_step);
  Matrix4Tween? _trip;
  Size _size = Size.zero;
  Star? _chosen;
  List<Star> _around = const [];
  String? _line;
  bool _landed = false;

  @override
  void dispose() {
    _travel.dispose();
    _view.dispose();
    super.dispose();
  }

  void _step() {
    if (_trip != null) _view.value = _trip!.transform(Curves.easeInOutCubic.transform(_travel.value));
  }

  /// Where a star is on the paper, before any zoom.
  Offset _place(Star s) => Offset(24 + s.x * (_size.width - 48), 150 + s.y * (_size.height - 330));

  void _fly(Offset to, double zoom) {
    // the chosen star stops above the card
    final eye = Offset(_size.width / 2, _size.height * 0.38);
    final end = Matrix4.identity()
      ..translateByDouble(eye.dx - to.dx * zoom, eye.dy - to.dy * zoom, 0, 1)
      ..scaleByDouble(zoom, zoom, 1, 1);
    if (calm(context)) {
      _view.value = end;
      return;
    }
    _trip = Matrix4Tween(begin: _view.value.clone(), end: end);
    _travel.forward(from: 0);
  }

  void _choose(Star star, {bool fly = true}) {
    HapticFeedback.selectionClick();
    setState(() {
      _chosen = star;
      _around = widget.sky.neighbours(star);
    });
    if (fly) _fly(_place(star), max(_view.value.getMaxScaleOnAxis(), 5));
  }

  void _touch(Offset at) {
    final here = _view.toScene(at), reach = 26 / _view.value.getMaxScaleOnAxis();
    Star? best;
    var least = reach;
    for (final s in widget.sky.stars) {
      if (_line != null && s.player.position != _line) continue;
      final far = (_place(s) - here).distance;
      if (far < least) {
        least = far;
        best = s;
      }
    }
    if (best != null) {
      _choose(best);
    } else if (_chosen != null) {
      setState(() {
        _chosen = null;
        _around = const [];
      });
    }
  }

  void _whole() {
    setState(() {
      _chosen = null;
      _around = const [];
    });
    if (calm(context)) {
      _view.value = Matrix4.identity();
      return;
    }
    _trip = Matrix4Tween(begin: _view.value.clone(), end: Matrix4.identity());
    _travel.forward(from: 0);
  }

  void _arrive() {
    _landed = true;
    final start = widget.sky.stars.where((s) => s.player.id == widget.start).firstOrNull;
    if (start != null) {
      _choose(start);
    } else if (widget.start != null) {
      toast(context, 'Ce joueur n’est pas sur la carte : il n’a pas assez joué.');
    }
  }

  Future<void> _search() async {
    final found = await showModalBottomSheet<Star>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _Finder(stars: widget.sky.stars),
    );
    if (found != null && mounted) {
      if (_line != null && found.player.position != _line) setState(() => _line = null);
      _choose(found);
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      _size = box.biggest;
      if (!_landed) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && !_landed) _arrive();
        });
      }
      final chosen = _chosen;
      return Stack(
        children: [
          const Positioned.fill(child: ColoredBox(color: Color(0xF20B1120))),
          Positioned.fill(
            child: Semantics(
              label: 'Carte de ${f.plural(widget.sky.stars.length, 'joueur')}. Utilisez la recherche pour en choisir un.',
              child: GestureDetector(
                onTapUp: (d) => _touch(d.localPosition),
                child: InteractiveViewer(
                  transformationController: _view,
                  minScale: 1,
                  maxScale: _deepest,
                  boundaryMargin: EdgeInsets.all(_size.width),
                  onInteractionStart: (_) => _travel.stop(),
                  // the painter reads the zoom itself: stars stay sharp and names stay readable
                  child: CustomPaint(size: _size, painter: _SkyPainter(sky: widget.sky, view: _view, place: _place, chosen: chosen, around: _around, line: _line)),
                ),
              ),
            ),
          ),
          SafeArea(
            bottom: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 4, 8, 0),
                  child: Row(
                    children: [
                      IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs'), icon: const Icon(Icons.arrow_back_rounded)),
                      const Expanded(child: StretchTitle('Player Galaxy', size: 26, maxLines: 1)),
                      IconButton(tooltip: 'Voir toute la carte', onPressed: _whole, icon: const Icon(Icons.zoom_out_map_rounded)),
                      IconButton(tooltip: 'Chercher un joueur', onPressed: _search, icon: const Icon(Icons.search_rounded, color: Night.accent)),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 2, 18, 0),
                  child: Wrap(
                    spacing: 8,
                    children: [for (final (key, label) in _lines) _Light(label: label, color: _lights[key]!, on: _line == null || _line == key, onTap: () => _filter(key))],
                  ),
                ),
              ],
            ),
          ),
          Positioned(
            left: 12, right: 12, bottom: 12 + MediaQuery.paddingOf(context).bottom,
            child: AnimatedSwitcher(
              duration: Duration(milliseconds: calm(context) ? 0 : 320),
              switchInCurve: Curves.easeOutCubic,
              transitionBuilder: (child, t) => FadeTransition(opacity: t, child: SlideTransition(position: Tween(begin: const Offset(0, 0.25), end: Offset.zero).animate(t), child: child)),
              child: chosen == null
                  ? Text(
                      'Deux points voisins font la même chose sur le terrain. Écartez deux doigts pour voyager, touchez un point pour voir qui c’est.',
                      key: const ValueKey('help'), textAlign: TextAlign.center, style: type(14, color: Night.muted, height: 1.4),
                    )
                  : _card(chosen),
            ),
          ),
        ],
      );
    },
  );

  void _filter(String key) {
    HapticFeedback.selectionClick();
    setState(() {
      _line = _line == key ? null : key;
      if (_line != null && _chosen != null && _chosen!.player.position != _line) {
        _chosen = null;
        _around = const [];
      }
    });
  }

  Widget _card(Star star) {
    final p = star.player, zone = widget.sky.zones.where((z) => z.id == star.zone).firstOrNull;
    return Panel(
      key: ValueKey(p.id),
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Avatar(face: (id: p.id, name: p.name), size: 58),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(22, width: 100)),
                    const SizedBox(height: 5),
                    Text([f.role(p.role), ?p.club].join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(14, color: Night.muted)),
                    Text(zone?.name ?? 'À part : personne ne joue vraiment comme lui', style: type(14, weight: 700, color: _lights[p.position] ?? Night.fg)),
                  ],
                ),
              ),
              IconButton.filled(tooltip: 'Ouvrir sa fiche', onPressed: () => context.push('/joueurs/${p.id}'), icon: const Icon(Icons.arrow_forward_rounded)),
            ],
          ),
          const SizedBox(height: 12),
          Text('Ses voisins', style: type(13.5, color: Night.muted)),
          const SizedBox(height: 6),
          SizedBox(
            height: 78,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                for (final n in _around)
                  Semantics(
                    button: true,
                    label: 'Aller à ${n.player.name}',
                    excludeSemantics: true,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => _choose(n),
                      child: SizedBox(
                        width: 74,
                        child: Column(
                          children: [
                            Avatar(face: (id: n.player.id, name: n.player.name), size: 48),
                            const SizedBox(height: 4),
                            Text(n.player.name.split(' ').last, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12.5, weight: 600)),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// A line of the team, switched on or off like a lamp.
class _Light extends StatelessWidget {
  const _Light({required this.label, required this.color, required this.on, required this.onTap});

  final String label;
  final Color color;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: on,
    child: InkWell(
      borderRadius: BorderRadius.circular(20),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 12, 10, 12),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              width: 12, height: 12,
              decoration: BoxDecoration(shape: BoxShape.circle, color: on ? color : Night.raised, boxShadow: [if (on) BoxShadow(color: color.withValues(alpha: 0.6), blurRadius: 10)]),
            ),
            const SizedBox(width: 8),
            Text(label, style: type(15, weight: 700, color: on ? Night.fg : Night.muted)),
          ],
        ),
      ),
    ),
  );
}

class _SkyPainter extends CustomPainter {
  _SkyPainter({required this.sky, required this.view, required this.place, required this.chosen, required this.around, required this.line}) : super(repaint: view);

  final Sky sky;
  final TransformationController view;
  final Offset Function(Star) place;
  final Star? chosen;
  final List<Star> around;
  final String? line;

  @override
  void paint(Canvas canvas, Size size) {
    final zoom = view.value.getMaxScaleOnAxis(), chosen = this.chosen;
    // points grow slower than the map: zooming opens space between them
    final radius = 2.1 * pow(zoom, 0.45) / zoom;
    for (final MapEntry(key: position, value: color) in _lights.entries) {
      final lit = line == null || line == position;
      final spots = [for (final s in sky.stars) if (s.player.position == position && s != chosen) place(s)];
      Paint dot(double width, Color color) => Paint()
        ..color = color
        ..strokeWidth = width
        ..strokeCap = StrokeCap.round;
      if (lit) canvas.drawPoints(ui.PointMode.points, spots, dot(radius * 5, color.withValues(alpha: 0.13)));
      canvas.drawPoints(ui.PointMode.points, spots, dot(radius * 2, color.withValues(alpha: lit ? (chosen == null ? 0.92 : 0.55) : 0.1)));
    }

    if (chosen == null) {
      if (zoom < 3.4) {
        for (final z in sky.zones) {
          if (line == null || z.position == line) _text(canvas, z.name, place(z.middle), 15.5 / zoom, Night.fg, weight: 800);
        }
      }
    } else {
      final at = place(chosen), color = _lights[chosen.player.position] ?? Night.fg;
      for (final n in around) {
        canvas.drawLine(
          at, place(n),
          Paint()
            ..color = Night.fg.withValues(alpha: 0.35)
            ..strokeWidth = 1.4 / zoom,
        );
        canvas.drawCircle(place(n), radius * 1.5, Paint()..color = _lights[n.player.position] ?? Night.fg);
      }
      canvas.drawCircle(at, radius * 4.4, Paint()..color = color.withValues(alpha: 0.22));
      canvas.drawCircle(at, radius * 2.3, Paint()..color = Night.fg);
      canvas.drawCircle(at, radius * 1.6, Paint()..color = color);
    }

    // close enough to read names: only the stars on the screen, and never one name on another
    if (zoom >= 3.4) {
      final window = MatrixUtils.inverseTransformRect(view.value, Offset.zero & size).inflate(10 / zoom), taken = <Rect>[];
      final order = [?chosen, ...around, for (final s in sky.stars) if (s != chosen && !around.contains(s) && (line == null || s.player.position == line)) s];
      var written = 0;
      for (final s in order) {
        final at = place(s);
        if (!window.contains(at)) continue;
        final near = s == chosen || around.contains(s), text = 12.5 / zoom;
        final name = s.player.name.split(' ').last;
        final below = at + Offset(0, (s == chosen ? radius * 4.6 : radius * 2) + text * 0.8);
        final room = Rect.fromCenter(center: below, width: name.length * text * 0.62, height: text * 1.3);
        if (taken.any((r) => r.overlaps(room))) continue;
        taken.add(room);
        _text(canvas, name, below, s == chosen ? text * 1.25 : text, near || chosen == null ? Night.fg : Night.muted, weight: near ? 760 : 560);
        if (++written > 60) break;
      }
    }
  }

  void _text(Canvas canvas, String text, Offset middle, double size, Color color, {double weight = 600}) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: type(size, weight: weight, color: color).copyWith(shadows: [Shadow(color: Night.bg, blurRadius: size * 0.45), Shadow(color: Night.bg, blurRadius: size * 0.2)])),
      textDirection: TextDirection.ltr,
    )..layout();
    painter.paint(canvas, middle - Offset(painter.width / 2, painter.height / 2));
    painter.dispose();
  }

  @override
  bool shouldRepaint(_SkyPainter old) => old.chosen != chosen || old.line != line || old.sky != sky || old.around != around;
}

/// The players of the map only: the others have no place on it.
class _Finder extends StatefulWidget {
  const _Finder({required this.stars});

  final List<Star> stars;

  @override
  State<_Finder> createState() => _FinderState();
}

class _FinderState extends State<_Finder> {
  String _text = '';

  @override
  Widget build(BuildContext context) {
    final wanted = plain(_text);
    final found = wanted.isEmpty ? const <Star>[] : widget.stars.where((s) => plain('${s.player.name} ${s.player.club ?? ''}').contains(wanted)).take(30).toList();
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 0, 18, MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height: 420,
        child: Column(
          children: [
            TextField(autofocus: true, onChanged: (v) => setState(() => _text = v), decoration: const InputDecoration(hintText: 'Un joueur ou un club', prefixIcon: Icon(Icons.search_rounded))),
            const SizedBox(height: 8),
            Expanded(
              child: wanted.isNotEmpty && found.isEmpty
                  ? Center(child: Text('Personne de ce nom sur la carte.', style: type(15, color: Night.muted)))
                  : ListView(
                      children: [
                        for (final s in found)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: Avatar(face: (id: s.player.id, name: s.player.name), size: 44),
                            title: Text(s.player.name, style: type(16, weight: 700)),
                            subtitle: Text([f.role(s.player.role), ?s.player.club].join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted)),
                            onTap: () => Navigator.pop(context, s),
                          ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
