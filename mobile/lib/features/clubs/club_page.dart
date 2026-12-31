import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../eleven/eleven_page.dart';

const leagues = ['GB1', 'ES1', 'IT1', 'L1', 'FR1'];

/// The real squad of a club, on the pitch.
class ClubPage extends StatelessWidget {
  const ClubPage({super.key, required this.id, required this.name});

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

/// Which club? The five leagues, one after the other under the thumb.
class ClubsPage extends StatefulWidget {
  const ClubsPage({super.key});

  @override
  State<ClubsPage> createState() => _ClubsPageState();
}

class _ClubsPageState extends State<ClubsPage> {
  String _league = leagues.first;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 4, 18, 6),
            child: Row(
              children: [
                IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/suivis'), icon: const Icon(Icons.arrow_back_rounded)),
                const Expanded(child: StretchTitle('Quel club ?', size: 28)),
              ],
            ),
          ),
          SizedBox(
            height: 60,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              children: [
                for (final code in leagues)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: PickChip(
                      label: f.league(code),
                      selected: code == _league,
                      onTap: () {
                        HapticFeedback.selectionClick();
                        setState(() => _league = code);
                      },
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: Loader<List<({int id, String name})>>(
              key: ValueKey(_league),
              load: () async {
                final league = await Services.of(context).api.kept<Json>('/dashboards/leagues/$_league');
                return [
                  for (final c in league['clubs'] as List)
                    if ((c as Json)['id'] != null && c['name'] != null) (id: (c['id'] as num).toInt(), name: c['name'] as String),
                ]..sort((a, b) => a.name.compareTo(b.name));
              },
              builder: (context, clubs, _) => SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(18, 8, 18, 30 + MediaQuery.paddingOf(context).bottom),
                child: Wrap(
                  spacing: 18,
                  runSpacing: 2,
                  children: [
                    for (final (i, club) in clubs.indexed)
                      Rise(
                        order: (i ~/ 3).clamp(0, 6),
                        child: Semantics(
                          button: true,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(8),
                            onTap: () => context.push('/clubs/${club.id}?nom=${Uri.encodeQueryComponent(club.name)}'),
                            child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(club.name, style: display(25, width: 78))),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
