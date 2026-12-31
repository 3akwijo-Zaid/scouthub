import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import 'services.dart';
import 'theme.dart';
import 'tilt.dart';

/// Someone to print.
typedef Face = ({int? id, String name});

/// A photo reduced to its light, ready to print. 0 is black, 1 is paper.
class Print {
  Print(this.side, this._light);

  static const _side = 112;

  static Future<Print?> decode(Uint8List bytes) async {
    try {
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: _side, targetHeight: _side);
      final image = (await codec.getNextFrame()).image;
      final data = await image.toByteData(); // premultiplied: transparent is black, so add the missing paper
      image.dispose();
      codec.dispose();
      if (data == null) return null;
      final light = Float32List(_side * _side);
      for (var i = 0; i < light.length; i++) {
        final r = data.getUint8(i * 4), g = data.getUint8(i * 4 + 1), b = data.getUint8(i * 4 + 2), a = data.getUint8(i * 4 + 3);
        final grey = (0.3 * r + 0.59 * g + 0.11 * b + (255 - a)) / 255;
        light[i] = (((grey * 1.3) - 0.5) * 1.3 + 0.5).clamp(0.0, 1.0);
      }
      return Print(_side, light);
    } on Exception {
      return null; // not a picture
    }
  }

  final int side;
  final Float32List _light;

  /// Light at (u, v), both from 0 to 1. Outside the photo there is only paper.
  double at(double u, double v) {
    final x = (u * side).floor(), y = (v * side).floor();
    return x < 0 || y < 0 || x >= side || y >= side ? 1 : _light[y * side + x];
  }
}

/// Photos of the players, each asked once.
class Pictures {
  Pictures(this._api);

  final ApiClient _api;
  final _prints = <int, Future<Print?>>{};
  final _bytes = <int, Future<Uint8List?>>{};
  final _ready = <int, Uint8List>{};

  Future<Uint8List?> photo(int id) => _bytes[id] ??= _once(_bytes, id, _api.picture('/media/players/$id')).then((b) {
    if (b != null) _ready[id] = b;
    return b;
  });

  final _crests = <int, Future<Uint8List?>>{};

  Future<Uint8List?> crest(int clubId) => _crests[clubId] ??= _once(_crests, clubId, _api.picture('/media/clubs/$clubId'));

  /// The photo if it is already here, for a picture that cannot wait.
  Uint8List? ready(int id) => _ready[id];

  Future<Print?> print(int id) => _prints[id] ??= _once(_prints, id, photo(id).then((b) => b == null ? null : Print.decode(b)));

  /// A failure is not remembered: the network may come back.
  Future<T?> _once<T>(Map<int, Future<T?>> cache, int id, Future<T?> work) => work.then((value) {
    if (value == null) cache.remove(id);
    return value;
  });
}

/// A player printed in dots like a match poster. The dots gather when he appears and swell under the finger.
/// With [twin], the finger opens a drop onto his Statistical Twin, printed in green.
class Poster extends StatefulWidget {
  const Poster({super.key, required this.face, this.twin, this.paper = Night.paper, this.gap = 6.5, this.alive = true});

  final Face face;
  final Face? twin;
  final Color paper;

  /// Distance between two dots.
  final double gap;

  /// False for a poster hidden behind another: it waits without spending the battery.
  final bool alive;

  @override
  State<Poster> createState() => _PosterState();
}

class _PosterState extends State<Poster> with SingleTickerProviderStateMixin {
  static const _drops = 11;

  final _frame = ValueNotifier(0);
  late final Ticker _ticker = createTicker(_step);
  Print? _front, _back;
  double _shown = 0; // the dots have gathered
  double _press = 0; // the finger is on the poster
  bool _touching = false;
  Offset _finger = Offset.zero;
  Size _size = Size.zero;
  Duration _last = Duration.zero;
  double _time = 0, _idle = 10;
  List<Offset> _trail = const [];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_front == null) _load();
  }

  @override
  void didUpdateWidget(Poster old) {
    super.didUpdateWidget(old);
    if (old.face.id != widget.face.id) {
      _front = null;
      _shown = 0;
    }
    if (old.twin?.id != widget.twin?.id) _back = null;
    if (old.face.id != widget.face.id || old.twin?.id != widget.twin?.id) _load();
    if (widget.alive != old.alive) _wake();
  }

  Future<void> _load() async {
    final pictures = Services.of(context).pictures;
    final face = widget.face.id, twin = widget.twin?.id;
    if (face != null && _front == null) {
      final print = await pictures.print(face);
      if (!mounted || widget.face.id != face) return;
      _front = print;
    }
    _wake();
    if (twin != null && _back == null) {
      final print = await pictures.print(twin);
      if (!mounted || widget.twin?.id != twin) return;
      _back = print;
      _wake();
    }
  }

  void _wake() {
    if (calm(context) || !widget.alive) {
      _shown = 1; // printed at once
      _frame.value++;
    } else if (!_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  void _step(Duration elapsed) {
    final dt = _last == Duration.zero ? 0.016 : min(0.05, (elapsed - _last).inMicroseconds / 1e6);
    _last = elapsed;
    _time += dt;
    _idle += dt;
    _shown = min(1, _shown + dt / 0.9);
    _press += ((_touching ? 1 : 0) - _press) * min(1, dt * 9);
    if (widget.twin != null && _size != Size.zero) _moveDrop();
    _frame.value++;
    // alone, the poster rests once printed; with a twin the drop keeps wandering
    if (!widget.alive || (_shown == 1 && widget.twin == null && !_touching && _press < 0.01)) _ticker.stop();
  }

  void _moveDrop() {
    final wander = Offset(_size.width * (0.5 + 0.25 * sin(_time / 1.5)), _size.height * (0.38 + 0.18 * sin(_time / 1.13 + 1)));
    final alone = !_touching && _idle > 1.2;
    final goal = alone ? wander : _finger;
    if (_trail.isEmpty) _trail = List.filled(_drops, wander);
    final next = <Offset>[];
    for (var i = 0; i < _drops; i++) {
      final lead = i == 0 ? goal : next[i - 1];
      next.add(Offset.lerp(_trail[i], lead, i == 0 ? (alone ? 0.05 : 0.28) : 0.4)!);
    }
    _trail = next;
  }

  void _touch(PointerEvent e) {
    _touching = true;
    _finger = e.localPosition;
    _idle = 0;
    _wake();
  }

  void _leave(PointerEvent _) {
    _touching = false;
    _idle = 0;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _frame.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    image: true,
    label: 'Photo de ${widget.face.name}',
    child: Listener(
      onPointerDown: _touch,
      onPointerMove: _touch,
      onPointerUp: _leave,
      onPointerCancel: _leave,
      child: LayoutBuilder(
        builder: (context, box) {
          _size = box.biggest;
          return RepaintBoundary(
            child: CustomPaint(size: _size, painter: _PosterPainter(this, Services.of(context).tilt, calm(context), Directionality.of(context))),
          );
        },
      ),
    ),
  );
}

class _PosterPainter extends CustomPainter {
  _PosterPainter(this.s, this.tilt, this.still, this.direction) : super(repaint: Listenable.merge([s._frame, tilt]));

  final _PosterState s;
  final Tilt tilt;
  final bool still;
  final TextDirection direction;

  static final _grids = <(Size, double), Float32List>{};

  /// Dots on a screen turned by 28 degrees, as a printer would, a little larger than the poster.
  static Float32List _grid(Size size, double gap) => _grids.putIfAbsent((size, gap), () {
    if (_grids.length > 8) _grids.clear();
    final points = <double>[];
    final c = cos(28 * pi / 180), k = sin(28 * pi / 180), n = (size.longestSide * 0.8 / gap).ceil();
    for (var i = -n; i <= n; i++) {
      for (var j = -n; j <= n; j++) {
        final x = size.width / 2 + (i * c - j * k) * gap, y = size.height / 2 + (i * k + j * c) * gap;
        if (x > -gap * 2 && y > -gap * 2 && x < size.width + gap * 2 && y < size.height + gap * 2) points.addAll([x, y]);
      }
    }
    return Float32List.fromList(points);
  });

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    canvas
      ..save()
      ..clipRect(Offset.zero & size);
    _print(canvas, size, s._front, s.widget.face, s.widget.paper, finger: s.widget.twin == null ? s._finger : null);
    final twin = s.widget.twin;
    if (twin != null) {
      if (still) {
        final cut = Path()..addPolygon([Offset(size.width * 0.6, 0), Offset(size.width, 0), Offset(size.width, size.height), Offset(size.width * 0.42, size.height)], true);
        canvas.clipPath(cut);
        _print(canvas, size, s._back, twin, Night.accent);
      } else if (s._trail.isNotEmpty) {
        final radius = size.shortestSide * (0.17 + 0.07 * s._press) * Curves.easeOut.transform(s._shown);
        final drop = Path(), edge = Path();
        for (var i = 0; i < s._trail.length; i++) {
          // each circle turns around its place: the edge keeps rolling, even at rest
          final at = s._trail[i] + Offset(cos(s._time / 0.7 + i * 0.42), sin(s._time / 0.83 + i * 0.36)) * radius * 0.32;
          final r = radius * (0.95 - i / s._trail.length * 0.6);
          drop.addOval(Rect.fromCircle(center: at, radius: r));
          edge.addOval(Rect.fromCircle(center: at, radius: r + 4));
        }
        canvas
          ..drawPath(edge, Paint()..color = Night.accent)
          ..clipPath(drop);
        _print(canvas, size, s._back, twin, Night.accent);
      }
    }
    canvas.restore();
  }

  void _print(Canvas canvas, Size size, Print? print, Face face, Color paper, {Offset? finger}) {
    canvas.drawRect(Offset.zero & size, Paint()..color = paper);
    if (print == null) _letters(canvas, size, face.name, paper);

    final gap = s.widget.gap;
    final grid = _grid(size, gap);
    final side = size.height * 0.94;
    final left = (size.width - side) / 2 + tilt.value.dx * 14, top = size.height - side + 8 + tilt.value.dy * 10;
    const levels = 14;
    final buckets = List.generate(levels, (_) => <double>[]);
    for (var i = 0; i < grid.length; i += 2) {
      var x = grid[i], y = grid[i + 1];
      final light = print?.at((x - left) / side, (y - top) / side) ?? 1;
      var r = 0.16 + 0.62 * sqrt(1 - light);
      // gathering: from the top left corner to the bottom right one
      final late = (x / size.width * 0.35 + y / size.height * 0.65).clamp(0.0, 1.0);
      final here = ((s._shown * 1.7 - late * 0.7)).clamp(0.0, 1.0);
      r *= here * (2 - here);
      if (finger != null && s._press > 0.01) {
        final dx = x - finger.dx, dy = y - finger.dy, d = sqrt(dx * dx + dy * dy);
        if (d < 96 && d > 0.1) {
          final pull = (1 - d / 96) * s._press;
          r *= 1 + 0.5 * pull;
          x += dx / d * pull * 13;
          y += dy / d * pull * 13;
        }
      }
      final level = (r / 0.9 * levels).floor();
      if (level > 0) buckets[min(level, levels - 1)].addAll([x, y]);
    }
    final dot = Paint()
      ..color = Night.bg
      ..strokeCap = StrokeCap.round;
    for (var l = 1; l < levels; l++) {
      if (buckets[l].isEmpty) continue;
      dot.strokeWidth = 2 * gap * (l + 0.5) / levels * 0.9;
      canvas.drawRawPoints(ui.PointMode.points, Float32List.fromList(buckets[l]), dot);
    }
  }

  void _letters(Canvas canvas, Size size, String name, Color paper) {
    final text = TextPainter(
      text: TextSpan(text: initials(name), style: type(size.shortestSide * 0.62, weight: 900, width: 80, color: Night.bg.withValues(alpha: 0.42), height: 1)),
      textDirection: direction,
    )..layout();
    text.paint(canvas, Offset((size.width - text.width) / 2, (size.height - text.height) * 0.42));
    text.dispose();
  }

  @override
  bool shouldRepaint(_PosterPainter old) => old.s != s || old.still != still;
}

/// A small round photo in colour, over the initials.
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.face, this.size = 48});

  final Face face;
  final double size;

  @override
  Widget build(BuildContext context) => ClipOval(
    child: Container(
      width: size, height: size, color: Night.raised, alignment: Alignment.center,
      child: face.id == null ? _name() : FutureBuilder(
        future: Services.of(context).pictures.photo(face.id!),
        builder: (context, photo) => photo.data == null
            ? _name()
            : Image.memory(photo.data!, width: size, height: size, fit: BoxFit.cover, alignment: const Alignment(0, -0.7), gaplessPlayback: true, excludeFromSemantics: true, errorBuilder: (_, _, _) => _name()),
      ),
    ),
  );

  Widget _name() => ExcludeSemantics(child: Text(initials(face.name), style: type(size * 0.34, weight: 800, color: Night.muted)));
}

/// The crest of a club on a white tile, like the site. Without the picture, its first letters.
class Crest extends StatelessWidget {
  const Crest({super.key, required this.clubId, required this.name, this.size = 34});

  final int clubId;
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: size, height: size, padding: EdgeInsets.all(size * 0.12), alignment: Alignment.center,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(size * 0.26)),
      child: FutureBuilder(
        future: Services.of(context).pictures.crest(clubId),
        builder: (_, picture) => picture.data == null ? _letters() : Image.memory(picture.data!, fit: BoxFit.contain, gaplessPlayback: true, excludeFromSemantics: true, errorBuilder: (_, _, _) => _letters()),
      ),
    ),
  );

  Widget _letters() => Text(initials(name), style: type(size * 0.32, weight: 860, color: Night.bg));
}
