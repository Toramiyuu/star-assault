$audioApiKey = $env:ELEVENLABS_AUDIO_API_KEY
if (-not $audioApiKey) { $audioApiKey = $env:ELEVENLABS_API_KEY }
if (-not $audioApiKey) { throw 'Set ELEVENLABS_API_KEY to generate audio.' }

$headers = @{
    "Accept" = "audio/mpeg"
    "Content-Type" = "application/json"
    "xi-api-key" = $audioApiKey
}

$sounds = @{
    "enemy_hit_generic" = "A dull thud of a projectile hitting metal"
    "enemy_shield_hit" = "A high-pitched energy shield deflecting a projectile"
    "enemy_freeze" = "The sound of ice cracking and forming"
    "enemy_slow" = "A futuristic power-down sound"
    "ui_pause_in" = "A futuristic whoosh sound for a menu appearing"
    "ui_pause_out" = "A futuristic whoosh sound for a menu disappearing"
    "ui_button_hover" = "A subtle, high-tech tick sound"
    "powerup_heart" = "A gentle, positive chime for collecting a health pack"
    "powerup_shield" = "A futuristic sound of a shield being energized"
    "powerup_bomb" = "A heavy, mechanical clunk for collecting a bomb"
    "powerup_magnet" = "A magnetic, humming sound for collecting a magnet"
    "weapon_switch" = "The sound of a futuristic weapon being equipped or powered up"
    "enemy_contact_damage" = "A scraping, metallic sound of a collision"
}

foreach ($name in $sounds.Keys) {
    $text = $sounds[$name]
    $body = @{
        "text" = $text
    } | ConvertTo-Json

    $outFile = "assets/audio/sfx/${name}.mp3"

    Invoke-WebRequest -Uri "https://api.elevenlabs.io/v1/sound-generation" -Method POST -Headers $headers -Body $body -OutFile $outFile
}
