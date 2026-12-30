import 'package:flutter/material.dart';

import '../core/format.dart';
import 'halftone.dart';
import 'services.dart';
import 'theme.dart';

/// Head and shoulders without a frame: the photo has no background, and its lower edge fades into the ground.
class CutOut extends StatelessWidget {
  const CutOut({super.key, required this.face, this.size = 96});

  final Face face;
  final double size;

  @override
  Widget build(BuildContext context) {
    final pictures = Services.of(context).pictures, id = face.id;
    final letters = Center(child: Text(initials(face.name), style: display(size * 0.42, width: 70)));
    return SizedBox.square(
      dimension: size,
      child: ShaderMask(
        blendMode: BlendMode.dstIn,
        shaderCallback: (r) => const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.black, Colors.black, Colors.transparent], stops: [0, 0.74, 1]).createShader(r),
        child: id == null
            ? letters
            : FutureBuilder(
                future: pictures.photo(id),
                initialData: pictures.ready(id),
                builder: (_, photo) => photo.data == null
                    ? letters
                    : Image.memory(photo.data!, fit: BoxFit.contain, alignment: Alignment.bottomCenter, gaplessPlayback: true, excludeFromSemantics: true, errorBuilder: (_, _, _) => letters),
              ),
      ),
    );
  }
}
