import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import 'transfer.dart';

/// Pull him back like a slingshot, aim at a league, let go. Where he lands, his season is ranked again.
class TransferPage extends StatelessWidget {
  const TransferPage({super.key, required this.id});

  final int id;

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Loader<Json>(load: () => api.kept<Json>('/players/$id'), builder: (context, player, _) => _Sling(player: player)),
      ),
    );
  }
}

class _Sling extends StatefulWidget {
  const _Sling({required this.player});

  final Json player;

  @override
  State<_Sling> createState() => _SlingState();
}

class _SlingState extends State<_Sling> with TickerProviderStateMixin {
  late final _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 520));
  late final _flight = AnimationController(vsync: this, duration: const Duration(milliseconds: 780));
  late final _shock = AnimationController(vsync: this, duration: const Duration(milliseconds: 620));
  late final List<String> _leagues = [for (final l in bigLeagues) if (l != widget.player['league']) l];
  Offset _pull = Offset.zero, _from = Offset.zero;
  int? _aim, _landed;
  Landing? _result;
  bool _asking = false;
  String? _problem;
  Size _size = Size.zero;

  Face get _face => (id: widget.player['id'] as int?, name: widget.player['name'] as String);
  Offset get _home => Offset(_size.width / 2, _size.height - 118);
  Offset _gate(int i) {
    final t = _leagues.length == 1 ? 0.5 : i / (_leagues.length - 1);
    return Offset(_size.width * (0.17 + 0.66 * t), _size.height * (0.34 - 0.11 * sin(pi * t)));
  }

  @override
  void initState() {
    super.initState();
    _back.addListener(() => setState(() => _pull = _from * (1 - Curves.elasticOut.transform(_back.value))));
  }

  @override
  void dispose() {
    _back.dispose();
    _flight.dispose();
    _shock.dispose();
    super.dispose();
  }

  /// The league in line with the elastic: he leaves the other way round.
  int? _aimed() {
    if (_pull.distance < 26 || _pull.dy < 4) return null;
    final angle = (-_pull).direction;
    var best = 0, least = double.infinity;
    for (var i = 0; i < _leagues.length; i++) {
      final gap = ((_gate(i) - _home).direction - angle).abs();
      if (gap < least) (best, least) = (i, gap);
    }
    return best;
  }

  void _drag(DragUpdateDetails d) {
    if (_flight.isAnimating || _landed != null) return;
    setState(() {
      final next = _pull + d.delta;
      // the further, the harder it pulls back
      _pull = next.distance > 112 ? next / next.distance * 112 : next;
      final aim = _aimed();
      if (aim != _aim && aim != null) HapticFeedback.selectionClick();
      _aim = aim;
    });
  }

  void _letGo(DragEndDetails _) {
    if (_landed != null || _flight.isAnimating) return;
    final aim = _aim;
    if (aim == null) {
      _from = _pull;
      _back.forward(from: 0);
      return;
    }
    _launch(aim);
  }

  Future<void> _launch(int i) async {
    if (_flight.isAnimating) return;
    HapticFeedback.mediumImpact();
    final answer = _rank(_leagues[i]);
    setState(() {
      _aim = i;
      _landed = null;
      _result = null;
      _problem = null;
      _from = _pull;
    });
    if (calm(context)) {
      _flight.value = 1;
    } else {
      await _flight.forward(from: 0).orCancel.catchError((Object _) {});
    }
    if (!mounted) return;
    HapticFeedback.heavyImpact();
    setState(() {
      _landed = i;
      _pull = Offset.zero;
      _asking = true;
    });
    _shock.forward(from: 0);
    Landing? result;
    String? problem;
    try {
      result = await answer;
      if (result == null) problem = 'Pas assez de joueurs de son poste à comparer dans ce championnat.';
    } on ApiError catch (e) {
      problem = e.message;
    }
    if (mounted) {
      setState(() {
        _asking = false;
        _result = result;
        _problem = problem;
      });
    }
  }

  Future<Landing?> _rank(String league) async {
    final api = Services.of(context).api, p = widget.player, position = p['position'] as String;
    final home = p['league'] == null ? const <Json>[] : await playersOf(api, p['league'] as String, position);
    return land(p, home, await playersOf(api, league, position), league);
  }

  void _again() {
    HapticFeedback.lightImpact();
    setState(() {
      _landed = null;
      _aim = null;
      _result = null;
      _problem = null;
      _flight.reset();
    });
  }

  /// Where he is during the flight: a curve that rises above the straight line.
  Offset _inAir(double t, int i) {
    final a = _home + _from, c = _gate(i), b = Offset((a.dx + c.dx) / 2, min(a.dy, c.dy) - _size.height * 0.1);
    return a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.player, club = p['club'] as String?;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 4, 18, 0),
          child: Row(
            children: [
              IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs/${p['id']}'), icon: const Icon(Icons.arrow_back_rounded)),
              const Expanded(child: StretchTitle('Transfert virtuel', size: 26)),
            ],
          ),
        ),
        Expanded(
          child: LayoutBuilder(
            builder: (context, box) {
              _size = box.biggest;
              return AnimatedBuilder(
                animation: Listenable.merge([_flight, _shock]),
                builder: (context, _) {
                  final flying = _flight.isAnimating || _landed != null, t = Curves.easeOutCubic.transform(_flight.value);
                  final at = flying && _aim != null ? _inAir(t, _aim!) : _home + _pull, size = flying ? 132 - 58 * t : 132.0;
                  return Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Positioned.fill(child: CustomPaint(painter: _SlingPainter(this))),
                      for (var i = 0; i < _leagues.length; i++) _name(i),
                      Positioned(
                        left: at.dx - size / 2, top: at.dy - size + 14, width: size, height: size,
                        child: Transform.rotate(
                          angle: flying && _landed == null ? sin(t * pi) * 0.5 : _pull.dx / 420,
                          child: Semantics(
                            label: '${_face.name}. Tirez vers le bas puis lâchez, ou touchez un championnat',
                            excludeSemantics: true,
                            child: GestureDetector(
                              behavior: HitTestBehavior.opaque,
                              onPanStart: (_) => _back.stop(),
                              onPanUpdate: _drag,
                              onPanEnd: _letGo,
                              child: CutOut(face: _face, size: size),
                            ),
                          ),
                        ),
                      ),
                      if (!flying && _pull == Offset.zero)
                        Positioned(
                          left: 24, right: 24, bottom: 26 + MediaQuery.paddingOf(context).bottom,
                          child: IgnorePointer(child: Text('Tirez ${_face.name.split(' ').last} vers le bas, visez, lâchez.', textAlign: TextAlign.center, style: type(15.5, weight: 650, color: Night.muted, height: 1.35))),
                        ),
                      if (_landed != null) _sheet(club),
                    ],
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _name(int i) {
    final on = _aim == i, at = _gate(i);
    // the chosen name grows: near an edge it grows inwards
    final inward = max(0.0, 78 - at.dx) - max(0.0, at.dx + 78 - _size.width);
    return Positioned(
      left: at.dx - 70, top: at.dy + 13, width: 140,
      child: Semantics(
        button: true,
        label: 'Le lancer en ${f.league(_leagues[i])}',
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {
            if (_landed == i) return;
            if (_landed != null) _again();
            _from = Offset.zero;
            _launch(i);
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: TweenAnimationBuilder<double>(
              tween: Tween(end: on ? 1 : 0),
              duration: calm(context) ? Duration.zero : const Duration(milliseconds: 260),
              curve: Curves.easeOutBack,
              builder: (_, t, _) => Transform.translate(offset: Offset(inward * t, 0), child: Text(
                switch (f.league(_leagues[i])) {
                  // two lines for a long name, one for "Ligue 1"
                  final name when name.length > 8 => name.replaceFirst(' ', '\n'),
                  final name => name,
                },
                textAlign: TextAlign.center,
                style: display(17 + 6 * t, width: (68 + 34 * t).clamp(62, 125), color: Color.lerp(Night.muted, Night.accent, t.clamp(0, 1))!),
              )),
            ),
          ),
        ),
      ),
    );
  }

  Widget _sheet(String? club) {
    final result = _result, best = result?.best ?? const <Move>[];
    return Positioned.fill(
      top: _size.height * 0.34 + 74,
      child: Rise(
        key: ValueKey(_landed),
        child: ListView(
          padding: EdgeInsets.fromLTRB(20, 6, 20, 20 + MediaQuery.paddingOf(context).bottom),
          children: [
            if (_asking) const Center(child: Padding(padding: EdgeInsets.all(30), child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Calcul de ses rangs'))),
            if (_problem != null) Text(_problem!, style: type(16, color: Night.muted, height: 1.45)),
            if (result != null) ...[
              Text(
                best.isEmpty ? 'En ${f.league(result.league)}, il resterait dans le peloton de son poste.' : 'En ${f.league(result.league)}, il serait parmi les meilleurs pour ${best.map((m) => 'les ${_inline(m.label)}').join(' et ')}.',
                style: display(25, width: 98).copyWith(height: 1.04),
              ),
              const SizedBox(height: 14),
              for (final (i, m) in result.moves.indexed) Rise(order: i, child: _Shift(move: m, field: result.field)),
              const SizedBox(height: 12),
              Text('Le cercle vide : son rang aujourd’hui. Le plein : son rang là-bas. Le niveau de chaque championnat n’est pas corrigé, ce n’est donc pas une prédiction.', style: type(13, color: Night.muted, height: 1.45)),
            ],
            const SizedBox(height: 16),
            OutlinedButton.icon(onPressed: _again, icon: const Icon(Icons.replay_rounded), label: const Text('Le relancer')),
          ],
        ),
      ),
    );
  }

  static String _inline(String label) => label == 'xG' ? label : label[0].toLowerCase() + label.substring(1);
}

/// From his rank today to his rank there.
class _Shift extends StatelessWidget {
  const _Shift({required this.move, required this.field});

  final Move move;
  final int field;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '${move.label} : ${move.rank == 1 ? 'premier' : '${move.rank}e'} sur $field',
    excludeSemantics: true,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Column(
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Expanded(child: Text(move.label, style: type(15, weight: 600))),
              Text(move.rank == 1 ? '1er' : '${move.rank}e', style: display(21, width: 90)),
              Text(' sur $field', style: type(13, color: Night.muted)),
            ],
          ),
          const SizedBox(height: 4),
          TweenAnimationBuilder<double>(
            tween: Tween(begin: (move.now ?? move.then).toDouble(), end: move.then.toDouble()),
            duration: calm(context) ? Duration.zero : const Duration(milliseconds: 900),
            curve: Curves.easeOutBack,
            builder: (_, then, _) => CustomPaint(size: const Size(double.infinity, 22), painter: _ShiftPainter(move.now?.toDouble(), then)),
          ),
        ],
      ),
    ),
  );
}

class _ShiftPainter extends CustomPainter {
  const _ShiftPainter(this.now, this.then);

  final double? now;
  final double then;

  @override
  void paint(Canvas canvas, Size size) {
    final y = size.height / 2;
    double x(double v) => 11 + (size.width - 22) * v.clamp(0, 100) / 100;
    Paint bar(Color c, double w) => Paint()
      ..color = c
      ..strokeWidth = w
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(0, y), Offset(size.width, y), bar(Night.raised, 5));
    if (now != null) {
      canvas
        ..drawLine(Offset(x(now!), y), Offset(x(then), y), bar((then >= now! ? Night.accent : Night.down).withValues(alpha: 0.65), 5))
        ..drawCircle(Offset(x(now!), y), 6.5, Paint()..color = Night.bg)
        ..drawCircle(
          Offset(x(now!), y),
          6.5,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2
            ..color = Night.line,
        );
    }
    canvas
      ..drawCircle(Offset(x(then), y), 13, Paint()..color = Night.bg)
      ..drawCircle(Offset(x(then), y), 9.5, Paint()..color = Night.accent);
  }

  @override
  bool shouldRepaint(_ShiftPainter old) => old.now != now || old.then != then;
}

/// The gates, the elastic, the line of aim, and the shock when he lands.
class _SlingPainter extends CustomPainter {
  _SlingPainter(this.s);

  final _SlingState s;

  @override
  void paint(Canvas canvas, Size size) {
    if (s._size.isEmpty) return;
    final free = !s._flight.isAnimating && s._landed == null;
    for (var i = 0; i < s._leagues.length; i++) {
      final at = s._gate(i), on = s._aim == i, oval = Rect.fromCenter(center: at, width: on ? 86 : 66, height: on ? 25 : 19);
      if (on) canvas.drawOval(oval.inflate(26), Paint()..color = Night.accent.withValues(alpha: 0.3)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 22));
      canvas
        ..drawOval(oval, Paint()..color = on ? Night.accent.withValues(alpha: 0.25) : const Color(0x66050E0C))
        ..drawOval(
          oval,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = on ? 3 : 1.8
            ..color = on ? Night.accent : Night.line.withValues(alpha: 0.55),
        );
      if (s._landed == i && s._shock.isAnimating) {
        final t = Curves.easeOut.transform(s._shock.value);
        for (final late in const [0.0, 0.25]) {
          final r = ((t - late) / (1 - late)).clamp(0.0, 1.0);
          canvas.drawOval(
            Rect.fromCenter(center: at, width: 80 + 300 * r, height: 24 + 90 * r),
            Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 5 * (1 - r)
              ..color = Night.accent.withValues(alpha: 1 - r),
          );
        }
      }
    }
    if (!free) return;

    final home = s._home, held = home + s._pull, left = home + const Offset(-74, -20), right = home + const Offset(74, -20);
    final post = Paint()
      ..color = Night.line.withValues(alpha: 0.6)
      ..strokeWidth = 7
      ..strokeCap = StrokeCap.round;
    canvas
      ..drawLine(left, left + const Offset(6, 58), post)
      ..drawLine(right, right + const Offset(-6, 58), post)
      ..drawOval(Rect.fromCenter(center: home + const Offset(0, 14), width: 104, height: 28), Paint()..color = const Color(0x66050E0C));
    final force = (s._pull.distance / 112).clamp(0.0, 1.0), hold = held + const Offset(0, 2);
    canvas.drawPath(
      Path()
        ..moveTo(left.dx, left.dy)
        ..quadraticBezierTo((left.dx + hold.dx) / 2, max(left.dy, hold.dy) - 4, hold.dx, hold.dy)
        ..quadraticBezierTo((right.dx + hold.dx) / 2, max(right.dy, hold.dy) - 4, right.dx, right.dy),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7 - 3.4 * force
        ..strokeCap = StrokeCap.round
        ..color = Color.lerp(Night.accent, Night.warn, force)!,
    );
    if (s._aim != null) {
      final to = s._gate(s._aim!), a = held, b = Offset((a.dx + to.dx) / 2, min(a.dy, to.dy) - size.height * 0.1);
      for (var i = 2; i < 20; i++) {
        final t = i / 20, p = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + to * (t * t);
        canvas.drawCircle(p, 4.4 - 2.6 * t, Paint()..color = Night.accent.withValues(alpha: 0.35 + 0.65 * force * (1 - t * 0.4)));
      }
    }
  }

  @override
  bool shouldRepaint(_SlingPainter old) => true;
}
