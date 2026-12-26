# Flatmate compatibility

Open **View Compatibility** on a flatmate's discovery card on web or mobile. The API compares the
signed-in member's saved profile with the selected profile. The comparison uses the preferred city,
complete monthly budget ranges, and the six lifestyle answers saved through the personality
questionnaire.

Each factor available for both members has equal weight. Budget ranges align when they overlap,
including at an endpoint. Cities align after trimming, normalizing whitespace, and ignoring case.
Lifestyle answers align when the selected choices are identical. The percentage is the number of
aligned factors divided by the number compared, rounded to the nearest integer. Missing or invalid
answers are excluded. When no factors can be compared, the page displays no score. The result is a
conversation aid, not an AI prediction.

The API route is `GET /flatmates/:targetUserId/compatibility`. No database migration is needed
because the calculation uses existing profile fields.

To run the scoring tests from the project root, build the API and run
`node --test backend/test/compatibility.test.cjs`. These tests use synthetic profiles and require no
database.
