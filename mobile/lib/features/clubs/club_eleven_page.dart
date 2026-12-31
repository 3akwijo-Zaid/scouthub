import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../eleven/eleven_page.dart';

/// The real squad of a club, on the pitch.
class ClubElevenPage extends StatelessWidget {
  const ClubElevenPage({super.key, required this.id, required this.name});

  final int id;
  final String name;

  @override
  Widget build(BuildContext context) => Loader<List<Player>>(
    load: () async {
      final page = await Services.of(context).api.kept<Json>('/players', query: {'clubId': id, 'page': 0, 'size': 100, 'sort': 'minutes', 'direction': 'desc'});
      return squadOf([for (final p in page['content'] as List) p as Json]);
    },
    builder: (context, squad, _) => squad.length < 11
        ? Scaffold(
            body: Empty(
              title: 'Pas assez de joueurs',
              text: 'La base n’a que ${f.plural(squad.length, 'joueur')} pour ce club.',
              action: FilledButton(onPressed: () => context.canPop() ? context.pop() : context.go('/onze'), child: const Text('Revenir')),
            ),
          )
        : ElevenPage(key: ValueKey(id), club: name, squad: squad),
  );
}

/// The most used this season first. Minutes of an earlier season do not make a starter today.
List<Player> squadOf(List<Json> found) {
  final latest = found.map((p) => p['statsSeason'] as String? ?? '').fold('', (a, b) => a.compareTo(b) >= 0 ? a : b);
  num played(Json p) => (p['statsSeason'] as String? ?? '') == latest ? p['minutes'] as num? ?? 0 : 0;
  final sorted = [...found]..sort((a, b) => played(b).compareTo(played(a)));
  return [for (final p in sorted) Player.fromJson(p)];
}

