import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/models.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';

/// Five marks from 1 to 5, given by pulling the corners of a shape. Each step is felt in the hand.
/// The names are buttons too: a tap adds one point, and screen readers get plus and minus.
class RadarInput extends StatefulWidget {
  const RadarInput({super.key, required this.ratings, required this.onChanged});

  final Map<String, int> ratings;
  final ValueChanged<Map<String, int>> onChanged;

  @override
  State<RadarInput> createState() => _RadarInputState();
}

class _RadarInputState extends State<RadarInput> with SingleTickerProviderStateMixin {
  late final _move = AnimationController(vsync: this, duration: const Duration(milliseconds: 240));
  late List<double> _from = _target, _shown = _target;
  int? _held;

  List<double> get _target => [for (final m in marks) (widget.ratings[m.key] ?? 0).toDouble()];

  @override
  void initState() {
    super.initState();
    _move.addListener(() {
      final t = Curves.easeOutBack.transform(_move.value), to = _target;
      setState(() => _shown = [for (var i = 0; i < to.length; i++) _from[i] + (to[i] - _from[i]) * t]);
    });
  }

  @override
  void didUpdateWidget(RadarInput old) {
    super.didUpdateWidget(old);
    if (identical(old.ratings, widget.ratings)) return;
    _from = _shown;
    if (calm(context)) {
      _shown = _target;
    } else {
      _move.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _move.dispose();
    super.dispose();
  }

  void _set(int index, int value) {
    final key = marks[index].key;
    if ((widget.ratings[key] ?? 0) == value) return;
    HapticFeedback.selectionClick();
    widget.onChanged({
      for (final e in widget.ratings.entries)
        if (e.key != key) e.key: e.value,
      if (value > 0) key: value,
    });
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final width = min(box.maxWidth, 380.0), size = Size(width, width * 0.92);
      final centre = Offset(width / 2, size.height * 0.53), radius = width * 0.33;
      final reach = radius * 1.12, corner = centre - Offset(reach, reach);
      void pull(Offset p, {bool start = false}) {
        final d = p - centre;
        if (start) {
          final turn = (atan2(d.dy, d.dx) + pi / 2) / (2 * pi / marks.length);
          _held = turn.round() % marks.length;
        }
        if (_held != null) _set(_held!, (d.distance / radius * 5).round().clamp(1, 5));
      }

      return Center(
        child: SizedBox.fromSize(
          size: size,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned.fill(child: CustomPaint(painter: _RadarPainter(_shown, centre, radius))),
              // only the shape itself wins over the page's scroll; around it the page moves
              Positioned.fromRect(
                rect: Rect.fromCircle(center: centre, radius: reach),
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTapDown: (e) => pull(e.localPosition + corner, start: true),
                  onVerticalDragStart: (e) => pull(e.localPosition + corner, start: true),
                  onVerticalDragUpdate: (e) => pull(e.localPosition + corner),
                  onHorizontalDragStart: (e) => pull(e.localPosition + corner, start: true),
                  onHorizontalDragUpdate: (e) => pull(e.localPosition + corner),
                ),
              ),
              for (var i = 0; i < marks.length; i++) _name(i, centre, radius),
            ],
          ),
        ),
      );
    },
  );

  Widget _name(int i, Offset centre, double radius) {
    final angle = -pi / 2 + i * 2 * pi / marks.length;
    final at = centre + Offset(cos(angle) * radius * 1.42, sin(angle) * radius * 1.3);
    final value = widget.ratings[marks[i].key] ?? 0;
    return Positioned(
      left: at.dx - 48, top: at.dy - 24, width: 96, height: 48,
      child: Semantics(
        label: marks[i].label,
        value: value == 0 ? 'pas de note' : '$value sur 5',
        increasedValue: '${min(5, value + 1)} sur 5',
        decreasedValue: value <= 1 ? 'pas de note' : '${value - 1} sur 5',
        onIncrease: () => _set(i, min(5, value + 1)),
        onDecrease: () => _set(i, max(0, value - 1)),
        excludeSemantics: true,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => _set(i, value == 5 ? 0 : value + 1),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(marks[i].label, style: type(13, weight: 650, color: value == 0 ? Night.muted : Night.fg)),
              Text(value == 0 ? '–' : '$value', style: type(17, weight: 860, color: value == 0 ? Night.muted : Night.accent)),
            ],
          ),
        ),
      ),
    );
  }
}

/// The same shape, small, to read.
class RadarView extends StatelessWidget {
  const RadarView({super.key, required this.ratings, this.size = 74});

  final Map<String, int> ratings;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    label: [for (final m in marks) if (ratings[m.key] != null) '${m.label} ${ratings[m.key]} sur 5'].join(', '),
    child: CustomPaint(size: Size.square(size), painter: _RadarPainter([for (final m in marks) (ratings[m.key] ?? 0).toDouble()], Offset(size / 2, size * 0.54), size * 0.46, handles: false)),
  );
}

class _RadarPainter extends CustomPainter {
  _RadarPainter(this.values, this.centre, this.radius, {this.handles = true});

  final List<double> values;
  final Offset centre;
  final double radius;
  final bool handles;

  Offset _at(int i, double value) {
    final angle = -pi / 2 + i * 2 * pi / values.length;
    return centre + Offset(cos(angle), sin(angle)) * radius * value / 5;
  }

  Path _shape(double Function(int i) value) => Path()..addPolygon([for (var i = 0; i < values.length; i++) _at(i, value(i))], true);

  @override
  void paint(Canvas canvas, Size size) {
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = Night.line.withValues(alpha: 0.3);
    if (handles) canvas.drawPath(_shape((_) => 5), Paint()..color = Night.bg.withValues(alpha: 0.6));
    for (var step = handles ? 1 : 5; step <= 5; step++) {
      canvas.drawPath(_shape((_) => step.toDouble()), ring);
    }
    for (var i = 0; i < values.length; i++) {
      canvas.drawLine(centre, _at(i, 5), ring);
    }
    // an unmarked corner stays near the centre so that the shape remains one
    final shape = _shape((i) => max(values[i], 0.35));
    canvas
      ..drawPath(shape, Paint()..color = Night.accent.withValues(alpha: 0.32))
      ..drawPath(shape, Paint()
        ..style = PaintingStyle.stroke
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = handles ? 3 : 1.6
        ..color = Night.accent);
    if (!handles) return;
    for (var i = 0; i < values.length; i++) {
      final at = _at(i, max(values[i], 0.35));
      canvas
        ..drawCircle(at, 11, Paint()..color = Night.bg)
        ..drawCircle(at, 8, Paint()..color = values[i] == 0 ? Night.muted : Night.accent);
    }
  }

  @override
  bool shouldRepaint(_RadarPainter old) => old.values != values || old.radius != radius;
}
