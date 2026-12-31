import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import '../auth/login_page.dart';

/// The scout, as the back of his shirt. It turns with the phone.
class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context), user = services.session.user;
    if (user == null) return const SizedBox.shrink();
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        leading: IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop()),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 0, 22, 24),
          children: [
            StretchTitle(user.name, size: 40),
            const SizedBox(height: 8),
            Text('${f.userRole(user.role)}, ${user.email}', style: type(15.5, color: Night.muted, height: 1.4)),
            const SizedBox(height: 18),
            ListenableBuilder(
              listenable: services.watchlist,
              builder: (context, _) {
                final count = services.watchlist.items?.length ?? 0;
                return Column(
                  children: [
                    BackShirt(name: user.name.split(RegExp(r'\s+')).last, number: count),
                    const SizedBox(height: 10),
                    Text(count == 0 ? 'Votre numéro monte à chaque joueur suivi.' : 'Votre numéro : ${f.plural(count, 'joueur suivi', 'joueurs suivis')}.', style: type(14, color: Night.muted)),
                  ],
                );
              },
            ),
            const SizedBox(height: 26),
            Panel(
              padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
              onTap: () => context.push('/glossaire'),
              child: Row(
                children: [
                  const Icon(Icons.menu_book_rounded, color: Night.accent),
                  const SizedBox(width: 14),
                  Expanded(child: Text('Le sens des chiffres', style: type(16, weight: 760))),
                  const Icon(Icons.chevron_right_rounded, color: Night.muted),
                ],
              ),
            ),
            const SizedBox(height: 12),
            const Panel(child: ServerTile()),
            const SizedBox(height: 12),
            OutlinedButton(
              style: OutlinedButton.styleFrom(backgroundColor: Night.bg),
              onPressed: () => _logout(context),
              child: const Text('Se déconnecter'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _logout(BuildContext context) async {
    final services = Services.of(context), waiting = services.outbox.waiting.length;
    if (waiting > 0) {
      final sure = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Des observations attendent'),
          content: Text('${f.plural(waiting, 'observation n’est pas encore partie', 'observations ne sont pas encore parties')}. Elles restent dans ce téléphone et partiront à votre prochaine connexion.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Rester connecté')),
            TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Se déconnecter')),
          ],
        ),
      );
      if (sure != true) return;
    }
    await services.session.logout();
  }
}

class BackShirt extends StatelessWidget {
  const BackShirt({super.key, required this.name, required this.number});

  final String name;
  final int number;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: ValueListenableBuilder<Offset>(
      valueListenable: Services.of(context).tilt,
      builder: (context, lean, _) => Transform(
        alignment: Alignment.center,
        transform: calm(context)
            ? Matrix4.identity()
            : (Matrix4.identity()
                ..setEntry(3, 2, 0.0011)
                ..rotateY(lean.dx * 0.6)
                ..rotateX(-lean.dy * 0.35)),
        child: SizedBox(width: 290, height: 290, child: CustomPaint(painter: _BackPainter(name.toUpperCase(), number, lean.dx))),
      ),
    ),
  );
}

class _BackPainter extends CustomPainter {
  _BackPainter(this.name, this.number, this.sheen);

  final String name;
  final int number;
  final double sheen;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 440);
    final body = Path()
      ..moveTo(150, 34)
      ..quadraticBezierTo(220, 94, 290, 34)
      ..lineTo(330, 48)
      ..lineTo(330, 420)
      ..quadraticBezierTo(330, 434, 316, 434)
      ..lineTo(124, 434)
      ..quadraticBezierTo(110, 434, 110, 420)
      ..lineTo(110, 48)
      ..close();
    Path sleeve(double s) => Path()
      ..moveTo(220 + 110 * s, 48)
      ..lineTo(220 + 190 * s, 84)
      ..quadraticBezierTo(220 + 206 * s, 92, 220 + 201 * s, 109)
      ..lineTo(220 + 171 * s, 195)
      ..quadraticBezierTo(220 + 164 * s, 210, 220 + 151 * s, 204)
      ..lineTo(220 + 110 * s, 187)
      ..close();
    final white = Paint()..color = Colors.white;
    canvas
      ..drawPath(sleeve(-1), white)
      ..drawPath(sleeve(1), white)
      ..save()
      ..clipPath(body)
      ..drawPaint(Paint()..color = Night.accent);
    for (var x = 110.0; x < 330; x += 52) {
      canvas.drawRect(Rect.fromLTWH(x, 0, 26, 440), Paint()..color = Colors.black.withValues(alpha: 0.09));
    }
    final at = 220 + sheen * 260;
    canvas
      ..drawPaint(
        Paint()
          ..shader = LinearGradient(colors: [Colors.white.withValues(alpha: 0), Colors.white.withValues(alpha: 0.4), Colors.white.withValues(alpha: 0)]).createShader(Rect.fromLTWH(at - 100, 0, 200, 440)),
      )
      ..restore()
      ..drawPath(
        Path()
          ..moveTo(150, 34)
          ..quadraticBezierTo(220, 94, 290, 34),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 9
          ..color = Colors.white,
      );
    _write(canvas, name, name.length > 9 ? 26 : 34, name.length > 9 ? 72 : 105, 128);
    _write(canvas, '$number', 210, number > 9 ? 75 : 100, 172);
  }

  void _write(Canvas canvas, String text, double size, double width, double top) {
    final painter = TextPainter(text: TextSpan(text: text, style: type(size, weight: 900, width: width, color: Night.bg, height: 1)), textDirection: TextDirection.ltr, maxLines: 1)..layout();
    painter.paint(canvas, Offset(220 - painter.width / 2, top));
    painter.dispose();
  }

  @override
  bool shouldRepaint(_BackPainter old) => old.name != name || old.number != number || old.sheen != sheen;
}
