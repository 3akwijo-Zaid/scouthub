import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';

/// A request to see a player is a match ticket. The scout goes by tearing its stub off with a finger: the paper gives way
/// tooth by tooth, and each tooth is felt. The two buttons do the same without the gesture.
class Ticket extends StatefulWidget {
  const Ticket({super.key, required this.request, required this.onTorn, required this.onDecline});

  final ObservationRequest request;
  final VoidCallback onTorn, onDecline;

  static const stub = 98.0, teeth = 15;

  @override
  State<Ticket> createState() => _TicketState();
}

class _TicketState extends State<Ticket> with TickerProviderStateMixin {
  late final _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 380));
  late final _fall = AnimationController(vsync: this, duration: const Duration(milliseconds: 620));
  double _torn = 0, _from = 0;
  int _teeth = 0;
  Offset _throw = const Offset(260, 420);

  @override
  void initState() {
    super.initState();
    _back.addListener(() => setState(() => _torn = _from * (1 - Curves.easeOutBack.transform(_back.value))));
  }

  @override
  void dispose() {
    _back.dispose();
    _fall.dispose();
    super.dispose();
  }

  void _pull(DragUpdateDetails d) {
    if (_fall.isAnimating) return;
    // away from the ticket or downwards, the way a hand tears
    setState(() => _torn = (_torn + (d.delta.dx * 0.9 + d.delta.dy * 0.45) / 150).clamp(0, 1));
    final teeth = (_torn * Ticket.teeth).floor();
    if (teeth != _teeth) {
      _teeth = teeth;
      HapticFeedback.selectionClick();
    }
    if (_torn >= 1) _tear(const Offset(260, 420));
  }

  void _release(DragEndDetails d) {
    if (_fall.isAnimating || _torn >= 1) return;
    final speed = d.velocity.pixelsPerSecond;
    if (_torn > 0.55 || (_torn > 0.2 && speed.dx > 700)) {
      _tear(Offset(max(180, speed.dx * 0.35), max(260, speed.dy * 0.35 + 300)));
      return;
    }
    _from = _torn;
    _teeth = 0;
    _back.forward(from: 0);
  }

  Future<void> _tear(Offset towards) async {
    HapticFeedback.heavyImpact();
    _throw = towards;
    setState(() => _torn = 1);
    if (!calm(context)) await _fall.forward(from: 0).orCancel.catchError((Object _) {});
    if (!mounted) return;
    widget.onTorn();
    // back from the notebook: a whole ticket again, if the player was not observed after all
    await Future<void>.delayed(const Duration(milliseconds: 600));
    if (mounted) {
      setState(() {
        _torn = 0;
        _teeth = 0;
        _fall.reset();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.request;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 206,
          child: LayoutBuilder(
            builder: (context, box) => Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned(left: 0, top: 0, bottom: 0, width: box.maxWidth - Ticket.stub, child: ClipPath(clipper: const _Teeth(right: true), child: _body(r))),
                Positioned(
                  right: 0, top: 0, bottom: 0, width: Ticket.stub,
                  child: AnimatedBuilder(
                    animation: _fall,
                    builder: (context, child) {
                      final t = Curves.easeIn.transform(_fall.value);
                      return Opacity(
                        opacity: 1 - t,
                        child: Transform.translate(
                          offset: _throw * t,
                          child: Transform(
                            // held by the last tooth, at the bottom, until it gives way
                            alignment: Alignment.bottomLeft,
                            transform: Matrix4.identity()
                              ..translateByDouble(_torn * 7, _torn * 2, 0, 1)
                              ..rotateZ(_torn * 0.34 + t * 0.8),
                            child: child,
                          ),
                        ),
                      );
                    },
                    child: Semantics(
                      container: true,
                      button: true,
                      label: 'J’y vais, déchirer le talon',
                      onTap: () => _tear(const Offset(260, 420)),
                      excludeSemantics: true,
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onHorizontalDragUpdate: _pull,
                        onHorizontalDragEnd: _release,
                        child: ClipPath(clipper: const _Teeth(right: false), child: _stub(r)),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 6),
        Row(
          children: [
            TextButton(onPressed: () => _tear(const Offset(260, 420)), child: const Text('J’y vais')),
            TextButton(onPressed: widget.onDecline, child: Text('Je ne peux pas', style: type(15, weight: 700, color: Night.muted))),
            const Spacer(),
            Text('Tirez le talon', style: type(13, color: Night.muted)),
            const Icon(Icons.swipe_right_alt_rounded, color: Night.muted, size: 20),
          ],
        ),
      ],
    );
  }

  Widget _body(ObservationRequest r) => Stack(
    fit: StackFit.expand,
    children: [
      Poster(face: (id: r.playerId, name: r.playerName), gap: 5),
      const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x330B1120), Color(0x000B1120), Color(0xF20B1120)], stops: [0, 0.3, 0.82]))),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 13, 20, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${r.requester} vous envoie voir', style: type(13, weight: 700)),
            const Spacer(),
            Text(r.playerName, maxLines: 2, style: display(27, width: 100)),
            const SizedBox(height: 5),
            Text(r.matchLabel ?? [f.role(r.playerRole), ?r.club].where((s) => s.isNotEmpty).join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(14, weight: 650)),
          ],
        ),
      ),
    ],
  );

  Widget _stub(ObservationRequest r) {
    final due = r.dueOn, days = r.daysLeft, late = days != null && days < 0;
    return ColoredBox(
      color: late ? Night.down : Night.accent,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: due == null
            ? [Text('Dès que\npossible', textAlign: TextAlign.center, style: display(17, color: Night.bg, width: 92))]
            : [
                Text('${due.day}', style: display(54, color: Night.bg, width: 86)),
                const SizedBox(height: 4),
                Text(f.shortMonth(due), style: type(15, weight: 800, color: Night.bg)),
                const SizedBox(height: 12),
                Text(late ? 'En retard' : days == 0 ? 'Aujourd’hui' : days == 1 ? 'Demain' : 'J-$days', style: type(13.5, weight: 800, color: Night.bg)),
              ],
      ),
    );
  }
}

/// Half circles punched along the side where the ticket is torn.
class _Teeth extends CustomClipper<Path> {
  const _Teeth({required this.right});

  final bool right;

  @override
  Path getClip(Size size) {
    const round = Radius.circular(20);
    final sheet = Path()
      ..addRRect(right ? RRect.fromRectAndCorners(Offset.zero & size, topLeft: round, bottomLeft: round) : RRect.fromRectAndCorners(Offset.zero & size, topRight: round, bottomRight: round));
    final holes = Path(), step = size.height / Ticket.teeth;
    for (var i = 0; i < Ticket.teeth; i++) {
      holes.addOval(Rect.fromCircle(center: Offset(right ? size.width : 0, step * (i + 0.5)), radius: step * 0.3));
    }
    return Path.combine(PathOperation.difference, sheet, holes);
  }

  @override
  bool shouldReclip(_Teeth old) => old.right != right;
}

/// Why he cannot go. Null when he changes his mind.
Future<String?> askReason(BuildContext context, String requester) => showDialog<String>(context: context, builder: (_) => _Refusal(requester: requester));

class _Refusal extends StatefulWidget {
  const _Refusal({required this.requester});

  final String requester;

  @override
  State<_Refusal> createState() => _RefusalState();
}

class _RefusalState extends State<_Refusal> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Vous ne pouvez pas y aller ?'),
    content: TextField(controller: _reason, maxLength: 300, maxLines: 3, minLines: 1, textCapitalization: TextCapitalization.sentences, decoration: InputDecoration(labelText: 'Un mot pour ${widget.requester}', counterText: '')),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Garder la demande')),
      TextButton(onPressed: () => Navigator.pop(context, _reason.text.trim()), child: Text('Refuser', style: type(15, weight: 700, color: Night.down))),
    ],
  );
}
