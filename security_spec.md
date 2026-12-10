# Security Specification & Payload-First TDD — Raport Digital BKB PAUD Pelangi Bangsa

## 1. Data Invariants
1. **Master Admin & Teacher Authority**: Only verified administrator (`ikhwanster@gmail.com`) or explicitly registered teachers in `/teachers/{uid}` can create/modify/delete classes, students, periodic assessments, and teacher sections of report cards.
2. **Self-Assigned Role Prevention**: A newly registered user creating `/users/{userId}` can only assign `role: "parent"` unless they are the bootstrapped admin. Users cannot escalate their own role to `"teacher"` or `"admin"`.
3. **Parent Isolation**: Parents can only read `students`, `assessments`, `reports` (when `status == "published"`), and `notifications` where `parentEmail == request.auth.token.email` (with `email_verified == true`) or `parentUid == request.auth.uid`.
4. **Tiered Update Permissions on Reports**: Parents can ONLY update `parentReflection`, `parentSignerName`, and `updatedAt` on a published report card belonging to their child; they cannot alter grades, narratives, attendance, or status.
5. **Relational Integrity**: Creating a `Student` requires the referenced `classId` to exist in `/classes/{classId}`. Creating an `AssessmentPoint` or `ReportCard` requires the referenced `studentId` to exist in `/students/{studentId}`.
6. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`; `teacherUid` and `createdAt` are immutable after creation (except admin override).
7. **Volumetric & ID Poisoning Protection**: All document IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128. Every string field has strict `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on User Registration**: Non-admin user attempts to create `/users/{uid}` with `role: "admin"` or `role: "teacher"`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Student**: Teacher creates `/students/stu_1` including an undeclared ghost field `isVerified: true`. -> Expected: `PERMISSION_DENIED`.
3. **Unverified Email Spoofing**: Request with `email: "ikhwanster@gmail.com"` and `email_verified: false` attempts to write to `/classes/cls_1`. -> Expected: `PERMISSION_DENIED`.
4. **Cross-Parent Student Snooping**: Parent A (`parentA@example.com`) attempts `get` or `list` on Parent B's student record. -> Expected: `PERMISSION_DENIED`.
5. **Parent Reading Draft Report**: Parent attempts `get` on their child's report card while `status == "draft"`. -> Expected: `PERMISSION_DENIED`.
6. **Parent Tampering Report Grades**: Parent attempts `update` on a published report card modifying `agamaLevel` or `sickDays`. -> Expected: `PERMISSION_DENIED`.
7. **Orphaned Student Write**: Teacher attempts to create `/students/stu_bad` referencing non-existent `classId: "non_existent"`. -> Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: Authenticated user attempts to create a document with ID `"../../bad_id_with_spaces_or_over_128_chars"`. -> Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Teacher attempts to create `/assessments/ass_1` with a forged past `createdAt` timestamp instead of `request.time`. -> Expected: `PERMISSION_DENIED`.
10. **PII Blanket Read**: Non-admin signed-in user attempts to `list` `/users` collection to scrape emails. -> Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Assessment Score**: Teacher attempts to write `agamaScore: 99` (out of 1..4 range) or a 10KB string into `periodLabel`. -> Expected: `PERMISSION_DENIED`.
12. **Teacher Impersonation**: Teacher A attempts to create a class with `teacherUid: "teacher_B_uid"`. -> Expected: `PERMISSION_DENIED`.
