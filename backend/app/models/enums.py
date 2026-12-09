import enum


class Role(str, enum.Enum):
    admin = "admin"
    enseignant = "enseignant"
    etudiant = "etudiant"


class AttendanceStatus(str, enum.Enum):
    present = "present"
    absent = "absent"
    retard = "retard"
