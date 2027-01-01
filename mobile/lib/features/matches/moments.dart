import 'dart:math';
import 'dart:ui' show clampDouble;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import 'net.dart';
import 'words.dart';

const _seen = 'moments.v1';

/// Seconds each one stays before the next.
const _length = 6.5;

/// Goals and cards of the followed players, one after the other over the whole screen.
Future<void> showMoments(BuildContext context, List<AlertItem> items) => Navigator.of(context, rootNavigator: true).push(
  PageRouteBuilder<void>(
    opaque: true,
    transitionDuration: const Duration(milliseconds: 180),
    pageBuilder: (_, _, _) => MomentsPage(items: items),
    transitionsBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
  ),
);

/// Plays what has happened since the last visit, once.
class MomentsWatch extends StatefulWidget {
  const MomentsWatch({super.key, required this.child});

  final Widget child;

  @override
  State<MomentsWatch> createState() => _MomentsWatchState();
}

class _MomentsWatchState extends State<MomentsWatch> {
  late final _list = Services.of(context).watchlist;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _list.addListener(_look);
      _look();
    });
  }

  @override
  void dispose() {
    _list.removeListener(_look);
    super.dispose();
  }

  Future<void> _look() async {
    if (_busy || !_list.alerts.any((a) => a.moment && !a.read)) return;
    _busy = true;
    try {
      final stored = await SharedPreferences.getInstance(), last = stored.getInt(_seen) ?? 0;
      final news = [for (final a in _list.alerts) if (a.moment && !a.read && a.id > last) a].take(5).toList();
      if (news.isEmpty || !mounted || ModalRoute.of(context)?.isCurrent == false) return;
      await stored.setInt(_seen, news.map((a) => a.id).reduce(max));
      if (mounted) await showMoments(context, news);
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

class MomentsPage extends StatefulWidget {
  const MomentsPage({super.key, required this.items});

  final List<AlertItem> items;

  @override
  State<MomentsPage> createState() => _MomentsPageState();
}

class _MomentsPageState extends State<MomentsPage> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  final _time = ValueNotifier<double>(0);
  Duration _last = Duration.zero;
  NetScene? _net;
  int _at = 0;
  bool _held = false, _struck = false;
  double _pulled = 0;

  AlertItem get _now => widget.items[_at];

  @override
  void initState() {
    super.initState();
    _start(0);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (calm(context)) {
      _ticker.stop();
      _net?.still();
      _time.value = 3;
    } else if (!_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  void _start(int at) {
    _at = at;
    // one seed per alert: the drops fall the same way each time it is replayed
    _net = _now.kind == 'GOAL' ? NetScene(Random(_now.id)) : null;
    _struck = false;
    _time.value = 0;
  }

  void _tick(Duration t) {
    final dt = min(0.05, (t - _last).inMicroseconds / 1e6);
    _last = t;
    if (_held) return;
    _net?.step(dt);
    _time.value += dt;
    if (!_struck && _time.value >= (_net == null ? 0.42 : impact)) {
      _struck = true;
      HapticFeedback.heavyImpact(); // the ball in the net, the card in the air
    }
    if (_time.value >= _length) _move(1);
  }

  void _move(int by) {
    final next = _at + by;
    if (next >= widget.items.length) {
      Navigator.of(context).maybePop();
      _ticker.stop();
      return;
    }
    setState(() {
      _start(max(0, next));
      if (calm(context)) {
        _net?.still();
        _time.value = 3;
      }
    });
  }

  void _open() {
    final router = GoRouter.of(context);
    final matchId = _now.match?.id;
    final playerId = _now.playerId;
    Navigator.of(context).pop();
    if (matchId != null) {
      router.push('/matchs/$matchId');
    } else if (playerId != null) {
      router.push('/joueurs/$playerId');
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    _time.dispose();
    super.dispose();
  }

  Color get _tone => switch (_now.kind) { 'YELLOW' => const Color(0xFFFACC15), 'RED' => const Color(0xFFEF323C), _ => Night.accent };

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context), safe = MediaQuery.paddingOf(context), alert = _now, face = (id: alert.playerId, name: alert.playerName ?? '');
    final word = switch (alert.kind) { 'YELLOW' => 'JAUNE', 'RED' => 'ROUGE', _ => 'BUT' };
    return Scaffold(
      backgroundColor: Night.bg,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapUp: (e) => _move(e.localPosition.dx < size.width * 0.32 ? -1 : 1),
        onLongPressStart: (_) => _held = true,
        onLongPressEnd: (_) => _held = false,
        onVerticalDragUpdate: (e) => setState(() => _pulled = max(0, _pulled + e.delta.dy)),
        onVerticalDragEnd: (e) {
          if (_pulled > 110 || (e.primaryVelocity ?? 0) > 700) {
            Navigator.of(context).maybePop();
          } else {
            setState(() => _pulled = 0);
          }
        },
        child: Transform.translate(
          offset: Offset(0, _pulled),
          child: ValueListenableBuilder<double>(
            valueListenable: _time,
            builder: (context, t, _) {
              final goal = _net != null, hit = goal ? impact : 0.42;
              final wordIn = Curves.easeOutBack.transform(clampDouble((t - hit + (goal ? 0 : 0.2)) / 0.45, 0, 1));
              final faceIn = Curves.easeOutCubic.transform(clampDouble((t - (goal ? 1.85 : 0.1)) / 0.55, 0, 1)), textIn = Curves.easeOutCubic.transform(clampDouble((t - (goal ? 1.75 : 0.8)) / 0.45, 0, 1));
              final light = clampDouble((t - hit) / 0.25, 0, 1);
              return Stack(
                fit: StackFit.expand,
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: RadialGradient(center: const Alignment(0, -0.2), radius: 0.9, colors: [_tone.withValues(alpha: 0.34 * light), _tone.withValues(alpha: 0)]),
                    ),
                  ),
                  Positioned(
                    left: 10, right: 10, top: size.height * 0.16, height: size.height * 0.3,
                    child: Opacity(
                      opacity: clampDouble(wordIn, 0, 1),
                      child: Transform.scale(scale: 0.6 + 0.4 * wordIn, child: FittedBox(child: Text(word, style: display(200, width: goal ? 100 : 84, color: _tone)))),
                    ),
                  ),
                  Positioned(
                    left: 0, right: 0, top: size.height * 0.25 + 60 * (1 - faceIn),
                    child: Opacity(
                      opacity: faceIn,
                      child: Center(
                        child: ColorFiltered(
                          colorFilter: alert.kind == 'RED' ? const ColorFilter.matrix([0.3, 0.5, 0.1, 0, 0, 0.3, 0.5, 0.1, 0, 0, 0.3, 0.5, 0.1, 0, 0, 0, 0, 0, 1, 0]) : const ColorFilter.mode(Colors.transparent, BlendMode.dst),
                          child: CutOut(face: face, size: min(size.width * 0.86, size.height * 0.4)),
                        ),
                      ),
                    ),
                  ),
                  if (goal) RepaintBoundary(child: CustomPaint(painter: _NetPainter(_net!, _time))) else _card(size, t),
                  Positioned(
                    left: 0, right: 0, bottom: 0,
                    child: DecoratedBox(
                      decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Color(0xE60B1120), Night.bg], stops: [0, 0.38, 1])),
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(22, 70, 22, 22 + safe.bottom),
                        child: Opacity(opacity: textIn, child: Transform.translate(offset: Offset(0, 24 * (1 - textIn)), child: _text(alert))),
                      ),
                    ),
                  ),
                  Positioned(left: 14, right: 14, top: safe.top + 8, child: _progress(t)),
                  Positioned(
                    right: 8, top: safe.top + 18,
                    child: widget.items.length > 1
                        ? TextButton.icon(
                            onPressed: () => Navigator.of(context).maybePop(), iconAlignment: IconAlignment.end,
                            icon: const Icon(Icons.close_rounded, size: 20), label: const Text('Tout passer'),
                            style: TextButton.styleFrom(backgroundColor: Night.bg.withValues(alpha: 0.75), foregroundColor: Night.fg, minimumSize: const Size(48, 48), padding: const EdgeInsets.symmetric(horizontal: 16)),
                          )
                        : IconButton(
                            tooltip: 'Fermer', onPressed: () => Navigator.of(context).maybePop(), icon: const Icon(Icons.close_rounded, color: Night.fg),
                            style: IconButton.styleFrom(backgroundColor: Night.bg.withValues(alpha: 0.6), fixedSize: const Size(48, 48)),
                          ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _text(AlertItem alert) {
    final m = alert.match!;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(liveRegion: true, child: Text(alert.playerName ?? '', textAlign: TextAlign.center, style: display(40))),
        const SizedBox(height: 10),
        Text(sentence(alert), textAlign: TextAlign.center, style: type(16.5, weight: 600)),
        if (m.played) ...[
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Flexible(child: Text(f.club(m.home), maxLines: 2, textAlign: TextAlign.right, style: type(14.5, weight: 700))),
              const SizedBox(width: 9),
              Crest(clubId: m.homeId, name: f.club(m.home), size: 30),
              Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Text('${m.homeGoals}–${m.awayGoals}', style: display(27))),
              Crest(clubId: m.awayId, name: f.club(m.away), size: 30),
              const SizedBox(width: 9),
              Flexible(child: Text(f.club(m.away), maxLines: 2, style: type(14.5, weight: 700))),
            ],
          ),
        ],
        const SizedBox(height: 20),
        FilledButton(onPressed: _open, child: Text(_now.match != null ? 'Voir le match' : 'Voir sa fiche')),
      ],
    );
  }

  Widget _progress(double t) => ExcludeSemantics(
    child: Row(
      children: [
        for (var i = 0; i < widget.items.length; i++)
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(2),
                child: LinearProgressIndicator(minHeight: 3, value: i < _at ? 1 : i > _at ? 0 : clampDouble(t / _length, 0, 1), color: Night.fg, backgroundColor: Night.fg.withValues(alpha: 0.24)),
              ),
            ),
          ),
      ],
    ),
  );

  /// The card, pulled out of the pocket and held up.
  Widget _card(Size size, double t) {
    final up = Curves.easeOutBack.transform(clampDouble(t / 0.55, 0, 1)), turn = Curves.easeOut.transform(clampDouble(t / 0.7, 0, 1)), w = size.width * 0.3;
    return Positioned(
      left: size.width * 0.63, top: size.height * (0.72 - 0.47 * up),
      child: Transform(
        alignment: Alignment.center,
        transform: Matrix4.identity()
          ..setEntry(3, 2, 0.0014)
          ..rotateY(pi * 1.5 * (1 - turn))
          ..rotateZ(0.16 + 0.03 * sin(t * 3)),
        child: Container(
          width: w, height: w * 1.42, padding: EdgeInsets.all(w * 0.11),
          decoration: BoxDecoration(
            color: _tone, borderRadius: BorderRadius.circular(w * 0.09),
            boxShadow: [BoxShadow(color: _tone.withValues(alpha: 0.45), blurRadius: 40), const BoxShadow(color: Color(0x80000000), blurRadius: 18, offset: Offset(8, 14))],
          ),
          alignment: Alignment.topLeft,
          child: Text('${_now.match!.minute}’', style: display(w * 0.42, color: _now.kind == 'RED' ? Colors.white : Night.bg)),
        ),
      ),
    );
  }
}

class _NetPainter extends CustomPainter {
  _NetPainter(this.net, Listenable time) : super(repaint: time);

  final NetScene net;

  @override
  void paint(Canvas canvas, Size size) => net.draw(canvas, size);

  @override
  bool shouldRepaint(_NetPainter old) => old.net != net;
}
